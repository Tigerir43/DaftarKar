import { beforeEach, describe, expect, it } from 'vitest';
import type { DaftarDB } from '@/db/db';
import { growthMonthlyTrend, growthStats } from '@/domain/growth';
import { adSpend, campaignMetrics, channelMetrics } from '@/domain/advertising';
import { accountBalances } from '@/domain/finance';
import { createGrowthActivity, incrementGoal, createGrowthGoal, resolveGrowthActivity, setGrowthActivityActive, undoOccurrence } from '../growth';
import { createCampaign } from '../marketing';
import { createAccount, createTransaction } from '../finance';
import { convertLeadToCustomer, createCustomer, createLead } from '../crm';
import { createProject } from '../projects';
import { exportBackup, importBackup, parseBackupText, validateBackup, listSnapshots, restoreSnapshot } from '../backup';
import { purge, restore, softDelete } from '../trash';
import { completeReminder, createReminder, setEntityReminder } from '../reminders';
import { updateProject } from '../projects';
import { seedDemoData } from '@/db/seed';
import { cat, freshDb } from '@/test/helpers';
import { addDays, todayISO } from '@/lib/dates';

let db: DaftarDB;
const today = todayISO();
const d = (n: number) => addDays(today, n);

beforeEach(async () => {
  db = await freshDb();
});

describe('recurring growth activities', () => {
  it('one-click completion records history and schedules the next occurrence', async () => {
    const a = await createGrowthActivity({ title: 'پست اینستاگرام', frequency: 'every_2_days', nextDueDate: today });
    const next = await resolveGrowthActivity(a.id, 'done', '', today);
    expect(next).toBe(d(2));
    expect((await db.growth_activities.get(a.id))!.nextDueDate).toBe(d(2));
    const occ = await db.growth_occurrences.where('activityId').equals(a.id).toArray();
    expect(occ).toHaveLength(1);
    expect(occ[0]).toMatchObject({ status: 'done', dueDate: today });
  });

  it('late completion records missed occurrences and keeps the rate honest', async () => {
    const a = await createGrowthActivity({ title: 'استوری', frequency: 'daily', nextDueDate: d(-3) });
    await resolveGrowthActivity(a.id, 'done', '', today);
    const occ = await db.growth_occurrences.toArray();
    expect(occ.filter((o) => o.status === 'missed')).toHaveLength(2);
    expect((await db.growth_activities.get(a.id))!.nextDueDate).toBe(d(1));
    const s = growthStats(occ);
    expect(s).toMatchObject({ done: 1, missed: 2, skipped: 0 });
    expect(s.completionRate).toBeCloseTo(33.3, 1);
    expect(growthMonthlyTrend(occ, { from: d(-3), to: today }).reduce((x, m) => x + m.done, 0)).toBe(1);
  });

  it('skip, undo and re-activation', async () => {
    const a = await createGrowthActivity({ title: 'x', frequency: 'weekly', nextDueDate: today });
    await resolveGrowthActivity(a.id, 'skipped', '', today);
    const [o] = await db.growth_occurrences.toArray();
    expect(o.status).toBe('skipped');
    await undoOccurrence(o.id);
    expect((await db.growth_activities.get(a.id))!.nextDueDate).toBe(today);
    await db.growth_activities.update(a.id, { nextDueDate: d(-30) });
    await setGrowthActivityActive(a.id, false);
    await setGrowthActivityActive(a.id, true);
    expect((await db.growth_activities.get(a.id))!.nextDueDate).toBe(today);
  });

  it('goals become achieved when reaching the target', async () => {
    const g = await createGrowthGoal({ title: 'مشتری', targetValue: 2 });
    await incrementGoal(g.id, 1);
    await incrementGoal(g.id, 1);
    expect((await db.growth_goals.get(g.id))!.status).toBe('achieved');
  });
});

describe('advertising metrics', () => {
  it('connects ad expenses to campaigns and never invents missing metrics', async () => {
    const acc = await createAccount({ name: 'بانک', type: 'bank', openingBalance: 0 });
    const divar = (await db.advertising_channels.toArray()).find((c) => c.name === 'دیوار')!;
    const camp = await createCampaign({ name: 'آگهی', channelId: divar.id });
    const settings = (await db.app_settings.get('app'))!;
    let m = campaignMetrics(camp, [], [], []);
    expect(m.costPerLead).toBeNull();
    expect(m.costPerCustomer).toBeNull();
    await createTransaction({ type: 'expense', amount: 600_000, date: today, accountId: acc.id, campaignId: camp.id, categoryId: settings.advertisingCategoryId });
    await createTransaction({ type: 'expense', amount: 100_000, date: today, accountId: acc.id, categoryId: settings.advertisingCategoryId });
    const l1 = await createLead({ name: 'a', campaignId: camp.id, sourceChannelId: divar.id });
    await createLead({ name: 'b', campaignId: camp.id, sourceChannelId: divar.id });
    await createLead({ name: 'c', campaignId: camp.id, sourceChannelId: divar.id });
    const cust = await convertLeadToCustomer(l1.id);
    await createTransaction({ type: 'income', amount: 5_000_000, date: today, accountId: acc.id, customerId: cust.id });
    const [txs, leads, customers, campaigns] = await Promise.all([db.transactions.toArray(), db.leads.toArray(), db.customers.toArray(), db.advertising_campaigns.toArray()]);
    m = campaignMetrics(camp, txs, leads, customers);
    expect(m).toMatchObject({ spend: 600_000, leads: 3, customers: 1, revenue: 5_000_000, costPerLead: 200_000, costPerCustomer: 600_000 });
    const cm = channelMetrics(divar, campaigns, txs, leads, customers);
    expect(cm).toMatchObject({ spend: 600_000, leads: 3, customers: 1, revenue: 5_000_000 });
    expect(adSpend(txs, settings)).toBe(700_000);
  });
});

describe('reminders', () => {
  it('relative reminders follow the deadline; repeating reminders roll forward', async () => {
    const p = await createProject({ name: 'پ', deadline: d(10) });
    await setEntityReminder('project', p.id, 'موعد', p.deadline, 3);
    let r = (await db.reminders.toArray())[0];
    expect(r.date).toBe(d(7));
    await updateProject(p.id, { name: 'پ', deadline: d(20) });
    r = (await db.reminders.get(r.id))!;
    expect(r.date).toBe(d(17));
    const rep = await createReminder({ title: 'بکاپ', date: d(-1), repeat: 'weekly' });
    await completeReminder(rep.id, today);
    expect((await db.reminders.get(rep.id))!).toMatchObject({ status: 'active', date: d(6) });
    const once = await createReminder({ title: 'یکبار', date: today });
    await completeReminder(once.id, today);
    expect((await db.reminders.get(once.id))!.status).toBe('done');
  });
});

describe('recycle bin', () => {
  it('soft-deletes, restores and purges while detaching references', async () => {
    const c = await createCustomer({ fullName: 'حذفی' });
    const p = await createProject({ name: 'پ', customerId: c.id });
    await softDelete('customers', c.id);
    expect((await db.customers.get(c.id))!.deletedAt).toBeTruthy();
    await restore('customers', c.id);
    expect((await db.customers.get(c.id))!.deletedAt).toBeNull();
    await expect(purge('customers', c.id)).rejects.toThrow('سطل');
    await softDelete('customers', c.id);
    await purge('customers', c.id);
    expect(await db.customers.get(c.id)).toBeUndefined();
    expect((await db.projects.get(p.id))!.customerId).toBeNull();
  });
});

describe('backup', () => {
  it('exports, validates and restores (replace) with identical numbers', async () => {
    await seedDemoData(db, today);
    const accounts = await db.accounts.toArray();
    const txs = await db.transactions.toArray();
    const balancesBefore = [...accountBalances(accounts, txs).entries()].sort();
    const backup = await exportBackup();
    const text = JSON.stringify(backup);

    const fresh = await freshDb();
    await createCustomer({ fullName: 'باید پاک شود' });
    const v = parseBackupText(text);
    expect(v.errors).toEqual([]);
    expect(v.ok).toBe(true);
    await importBackup(v, 'replace');
    const after = [...accountBalances(await fresh.accounts.toArray(), await fresh.transactions.toArray()).entries()].sort();
    expect(after).toEqual(balancesBefore);
    expect(await fresh.customers.filter((c) => c.fullName === 'باید پاک شود').count()).toBe(0);
    expect(await fresh.customers.count()).toBe(await db.customers.count());
    // the pre-restore state is kept as an undo snapshot
    const snaps = await listSnapshots();
    expect(snaps.length).toBe(1);
    await restoreSnapshot(snaps[0].id);
    expect(await fresh.customers.filter((c) => c.fullName === 'باید پاک شود').count()).toBe(1);
  });

  it('merge keeps existing data and upserts backup rows', async () => {
    await createCustomer({ fullName: 'اول' });
    const b = await exportBackup();
    await createCustomer({ fullName: 'دوم' });
    await importBackup(validateBackup(JSON.parse(JSON.stringify(b))), 'merge');
    expect(await db.customers.count()).toBe(2);
  });

  it('rejects malformed and foreign files with Persian messages', async () => {
    expect(parseBackupText('not json').errors[0]).toContain('JSON');
    expect(validateBackup({ app: 'other' }).errors[0]).toContain('دفتر کار');
    const b = await exportBackup();
    const bad = JSON.parse(JSON.stringify(b));
    bad.tables.accounts.push({ id: 'x', name: 'y', type: 'bank', openingBalance: 1.5 });
    const v = validateBackup(bad);
    expect(v.ok).toBe(false);
    expect(v.errors[0]).toContain('accounts');
    const future = { ...JSON.parse(JSON.stringify(b)), format: 99 };
    expect(validateBackup(future).ok).toBe(false);
  });

  it('drops or detaches dangling references on import', async () => {
    const acc = await createAccount({ name: 'بانک', type: 'bank', openingBalance: 0 });
    await createTransaction({ type: 'income', amount: 100, date: today, accountId: acc.id, categoryId: await cat(db, 'income', 'مشاوره') });
    const b = JSON.parse(JSON.stringify(await exportBackup()));
    b.tables.transactions[0].projectId = 'ghost';
    b.tables.transactions.push({ ...b.tables.transactions[0], id: 'orphan', accountId: 'ghost-account', projectId: null });
    const v = validateBackup(b);
    expect(v.ok).toBe(true);
    expect(v.warnings.join(' ')).toContain('ارتباط');
    expect(v.counts.transactions).toBe(1);
    expect((v.data!.tables.transactions[0] as { projectId: string | null }).projectId).toBeNull();
  });
});

describe('demo seed', () => {
  it('produces consistent data', async () => {
    await seedDemoData(db, today);
    expect(await db.customers.count()).toBeGreaterThan(5);
    expect(await db.projects.count()).toBeGreaterThan(5);
    expect(await db.ai_tools.count()).toBeGreaterThan(5);
    const c = await createCustomer({ fullName: 'بعد از دمو' });
    expect(c.id).toBeTruthy();
  });
});
