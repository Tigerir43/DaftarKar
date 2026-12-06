/**
 * Behaviour the Android app depends on: which system notifications should exist for the current data,
 * how the system schedule is reconciled with it, what the back button does, and how files are saved.
 * Everything here is platform-independent logic, so it runs without a device.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { DaftarDB } from '@/db/db';
import { MAX_PLANNED_NOTIFICATIONS, notificationId, planNotifications, type PlannedNotification } from '@/domain/notificationPlan';
import type { AttentionInput } from '@/domain/attention';
import { addDays, todayISO } from '@/lib/dates';
import { toCsv } from '@/lib/csv';
import { reconcileNotifications, type NotificationDriver, type SignatureStore } from '@/platform/notifications';
import { closeTopLayerInDom, createBackHandler, EXIT_CONFIRM_MS, type BackEnvironment } from '@/app/back';
import { externalLinkTarget } from '@/platform/lifecycle';
import { phoneHref, whatsappHref } from '@/lib/text';
import { createInstallmentPlan, createObligation, payInstallment, recordObligationPayment, setObligationCancelled, updateInstallmentDueDate } from '../obligations';
import { cancelFollowUp, completeFollowUp, createCustomer, createFollowUp, snoozeFollowUp } from '../crm';
import { createProject, createTask, setProjectStatus, setTaskStatus } from '../projects';
import { completeReminder, createReminder, deleteReminder, setEntityReminder, snoozeReminder } from '../reminders';
import { createGrowthActivity, resolveGrowthActivity } from '../growth';
import { restore, softDelete } from '../trash';
import { updateSettings } from '../settings';
import { freshDb } from '@/test/helpers';

let db: DaftarDB;
/** A fixed "now" early in the morning, so same-day 09:00 notices are still ahead. */
const now = new Date();
now.setHours(6, 0, 0, 0);
const today = todayISO(now);
const d = (n: number) => addDays(today, n);

beforeEach(async () => {
  db = await freshDb();
});

async function input(): Promise<AttentionInput> {
  const [tasks, projects, obligations, installment_plans, installments, transactions, follow_ups, customers, leads, growth_activities, reminders, settings] = await Promise.all([
    db.tasks.toArray(),
    db.projects.toArray(),
    db.obligations.toArray(),
    db.installment_plans.toArray(),
    db.installments.toArray(),
    db.transactions.toArray(),
    db.follow_ups.toArray(),
    db.customers.toArray(),
    db.leads.toArray(),
    db.growth_activities.toArray(),
    db.reminders.toArray(),
    db.app_settings.get('app'),
  ]);
  return { tasks, projects, obligations, installment_plans, installments, transactions, follow_ups, customers, leads, growth_activities, reminders, settings: settings! };
}
const plan = async () => planNotifications(await input(), now);
const keys = async (prefix: string) => (await plan()).filter((n) => n.key.startsWith(prefix)).map((n) => n.key);
const at = (date: string, hh: number, mm = 0) => {
  const [y, m, dd] = date.split('-').map(Number);
  return new Date(y, m - 1, dd, hh, mm).getTime();
};

describe('notification plan', () => {
  it('uses stable, positive 31-bit ids that differ per item', () => {
    const a = notificationId('task:abc:2026-10-10:0');
    expect(a).toBe(notificationId('task:abc:2026-10-10:0'));
    expect(a).not.toBe(notificationId('task:abd:2026-10-10:0'));
    for (const k of ['', 'x', 'inst:9f3c:2027-01-01:3', 'یادآوری']) {
      const id = notificationId(k);
      expect(Number.isInteger(id)).toBe(true);
      expect(id).toBeGreaterThan(0);
      expect(id).toBeLessThanOrEqual(0x7fffffff);
    }
  });

  it('schedules a receivable ahead of time and on its due day, and stops when it is paid or cancelled', async () => {
    const acc = (await db.accounts.toArray())[0];
    await updateSettings({ reminders: { ...(await db.app_settings.get('app'))!.reminders, paymentDaysBefore: 3 } });
    const ob = await createObligation({ direction: 'receivable', counterpartyName: 'شرکت الف', amount: 5_000_000, dueDate: d(10) });
    const p = (await plan()).filter((n) => n.key.startsWith(`ob:${ob.id}`));
    expect(p.map((n) => n.at)).toEqual([at(d(7), 9), at(d(10), 9)]);
    expect(p[0].body).toContain('دریافتنی از شرکت الف');
    expect(p[0].body).toContain('روز تا سررسید');
    expect(p[1].body).toContain('سررسید امروز است');
    expect(p[0].target).toEqual({ type: 'obligation', id: ob.id });

    // partial payment: still due, the amount in the text follows the remaining balance
    await recordObligationPayment(ob.id, { amount: 2_000_000, date: today, accountId: acc.id });
    const partial = (await plan()).filter((n) => n.key.startsWith(`ob:${ob.id}`));
    expect(partial).toHaveLength(2);
    expect(partial[0].body).not.toBe(p[0].body);

    await recordObligationPayment(ob.id, { amount: 3_000_000, date: today, accountId: acc.id });
    expect(await keys(`ob:${ob.id}`)).toEqual([]);

    const other = await createObligation({ direction: 'payable', counterpartyName: 'ب', amount: 100, dueDate: d(4) });
    expect(await keys(`ob:${other.id}`)).toHaveLength(2);
    await setObligationCancelled(other.id, true);
    expect(await keys(`ob:${other.id}`)).toEqual([]);
    await setObligationCancelled(other.id, false);
    expect(await keys(`ob:${other.id}`)).toHaveLength(2);
  });

  it('follows the unpaid instalments: paying one removes it, the following ones stay, a moved date moves the notice', async () => {
    const acc = (await db.accounts.toArray())[0];
    const p = await createInstallmentPlan({ direction: 'payable', title: 'وام', counterpartyName: 'بانک', totalAmount: 900, count: 3, firstDueDate: d(5), recurrence: 'weekly' });
    const insts = (await db.installments.where('planId').equals(p.id).toArray()).sort((a, b) => a.seq - b.seq);
    const dueDay = async () => (await plan()).filter((n) => n.key.startsWith('inst:') && n.key.endsWith(':0')).map((n) => n.at);
    expect(await dueDay()).toEqual([at(d(5), 9), at(d(12), 9), at(d(19), 9)]);

    await payInstallment(insts[0].id, { amount: 300, date: today, accountId: acc.id });
    expect(await dueDay()).toEqual([at(d(12), 9), at(d(19), 9)]);

    await updateInstallmentDueDate(insts[1].id, d(14));
    expect(await dueDay()).toEqual([at(d(14), 9), at(d(19), 9)]);

    // the id of a moved instalment changes, so the old alarm is cancelled rather than left behind
    const moved = (await plan()).find((n) => n.key === `inst:${insts[1].id}:${d(14)}:0`)!;
    expect(moved.id).not.toBe(notificationId(`inst:${insts[1].id}:${d(12)}:0`));

    await softDelete('installment_plans', p.id);
    expect(await keys('inst:')).toEqual([]);
  });

  it('schedules follow-ups at their time and drops them when completed, cancelled or when the customer is deleted', async () => {
    const c = await createCustomer({ fullName: 'نرگس' });
    const f = await createFollowUp({ customerId: c.id, dueDate: d(2), dueTime: '16:30', reason: 'پیش‌فاکتور' });
    const [n] = (await plan()).filter((x) => x.key.startsWith(`fu:${f.id}`));
    expect(n.at).toBe(at(d(2), 16, 30));
    expect(n.title).toBe('پیگیری نرگس');
    expect(n.body).toContain('پیش‌فاکتور');

    await snoozeFollowUp(f.id, d(6));
    expect((await plan()).filter((x) => x.key.startsWith(`fu:${f.id}`)).map((x) => x.at)).toEqual([at(d(6), 16, 30)]);

    await softDelete('customers', c.id);
    expect(await keys('fu:')).toEqual([]);
    await restore('customers', c.id);
    expect(await keys('fu:')).toHaveLength(1);

    await completeFollowUp(f.id, { result: 'انجام شد' });
    expect(await keys(`fu:${f.id}`)).toEqual([]);

    const g = await createFollowUp({ customerId: c.id, dueDate: d(3) });
    await cancelFollowUp(g.id);
    expect(await keys(`fu:${g.id}`)).toEqual([]);
  });

  it('covers task and project deadlines and growth activities, and forgets finished ones', async () => {
    const t = await createTask({ title: 'ارسال فاکتور', dueDate: d(1), dueTime: '11:15' });
    const p = await createProject({ name: 'سایت فروشگاهی', deadline: d(8) });
    await setProjectStatus(p.id, 'active');
    const idea = await createProject({ name: 'فقط ایده', deadline: d(8) });
    await setProjectStatus(idea.id, 'idea');
    const g = await createGrowthActivity({ title: 'پست اینستاگرام', frequency: 'weekly', nextDueDate: d(2) });

    let all = await plan();
    expect(all.find((n) => n.key === `task:${t.id}:${d(1)}:0`)?.at).toBe(at(d(1), 11, 15));
    expect(all.some((n) => n.key.startsWith(`proj:${p.id}`) && n.at === at(d(8), 9))).toBe(true);
    expect(all.some((n) => n.key.startsWith(`proj:${idea.id}`))).toBe(false);
    expect(all.find((n) => n.key.startsWith(`growth:${g.id}`))?.at).toBe(at(d(2), 9));

    await setTaskStatus(t.id, 'done');
    await setProjectStatus(p.id, 'completed');
    await resolveGrowthActivity(g.id, 'done', '', d(2));
    all = await plan();
    expect(all.some((n) => n.key.startsWith('task:') || n.key.startsWith('proj:'))).toBe(false);
    // a recurring activity moves on to its next date instead of repeating the old one
    const next = all.filter((n) => n.key.startsWith(`growth:${g.id}`));
    expect(next).toHaveLength(1);
    expect(next[0].at).toBeGreaterThan(at(d(2), 9));

    await setTaskStatus(t.id, 'todo');
    expect(await keys(`task:${t.id}`)).toHaveLength(1);
  });

  it("schedules the user's reminders at their exact time; snooze, completion and deletion update the plan", async () => {
    const r = await createReminder({ title: 'تمدید دامنه', date: d(3), time: '14:00', notes: 'از پنل' });
    let [n] = (await plan()).filter((x) => x.key.startsWith(`rem:${r.id}`));
    expect(n).toMatchObject({ at: at(d(3), 14), title: 'تمدید دامنه', body: 'از پنل', target: { type: 'reminder', id: r.id } });

    await snoozeReminder(r.id, 60);
    [n] = (await planNotifications(await input(), new Date())).filter((x) => x.key.startsWith(`rem:${r.id}`));
    expect(Math.abs(n.at - (Date.now() + 3_600_000))).toBeLessThan(5_000);

    await completeReminder(r.id);
    expect(await keys(`rem:${r.id}`)).toEqual([]);

    const weekly = await createReminder({ title: 'گزارش هفتگی', date: d(1), repeat: 'weekly' });
    await completeReminder(weekly.id, d(1));
    const rolled = (await plan()).filter((x) => x.key.startsWith(`rem:${weekly.id}`));
    expect(rolled.map((x) => x.at)).toEqual([at(d(8), 9)]);

    await deleteReminder(weekly.id);
    expect(await keys(`rem:${weekly.id}`)).toEqual([]);
  });

  it('does not announce the same item twice on one day when it also has a reminder', async () => {
    const t = await createTask({ title: 'جلسه', dueDate: d(4) });
    await setEntityReminder('task', t.id, 'یادآوری جلسه', d(4), 0);
    const sameDay = (await plan()).filter((n) => n.at >= at(d(4), 0) && n.at < at(d(5), 0));
    expect(sameDay.map((n) => n.key.split(':')[0])).toEqual(['rem']);
    // the reminder opens the task it belongs to
    expect(sameDay[0].target).toEqual({ type: 'task', id: t.id });
  });

  it('never plans anything in the past, keeps the earliest ones and returns them in time order', async () => {
    await createTask({ title: 'گذشته', dueDate: d(-2) });
    await createTask({ title: 'خیلی دور', dueDate: d(400) });
    expect(await plan()).toEqual([]);

    for (let i = 1; i <= MAX_PLANNED_NOTIFICATIONS + 15; i++) await createTask({ title: `کار ${i}`, dueDate: d(((i * 7) % 80) + 1) });
    const all = await plan();
    expect(all).toHaveLength(MAX_PLANNED_NOTIFICATIONS);
    expect(all.every((n) => n.at > now.getTime())).toBe(true);
    expect(all.map((n) => n.at)).toEqual([...all.map((n) => n.at)].sort((a, b) => a - b));
    expect(new Set(all.map((n) => n.id)).size).toBe(all.length);
  });
});

// ------------------------------------------------------------------ reconciliation

/** Stands in for the system's alarm table; `pending` is what would really fire. */
function fakeSystem(initial: number[] = []) {
  const pending = new Set(initial);
  const log: string[] = [];
  const driver: NotificationDriver = {
    cancel: async (ids) => {
      for (const id of ids) pending.delete(id);
      log.push(`cancel:${[...ids].sort((a, b) => a - b).join(',')}`);
    },
    schedule: async (n) => {
      pending.add(n.id);
      log.push(`schedule:${n.id}`);
    },
  };
  let saved: Record<string, string> = {};
  const store: SignatureStore = { read: () => saved, write: (v) => (saved = v) };
  return { pending, log, driver, store };
}
const note = (id: number, over: Partial<PlannedNotification> = {}): PlannedNotification => ({ id, key: `k${id}`, at: 1_900_000_000_000 + id, title: `t${id}`, body: 'b', target: { type: 'task', id: 'x' }, ...over });

describe('notification reconciliation', () => {
  it('schedules new items once and leaves unchanged ones alone', async () => {
    const sys = fakeSystem();
    expect(await reconcileNotifications(sys.driver, [note(1), note(2)], sys.store)).toEqual({ scheduled: 2, cancelled: 0 });
    sys.log.length = 0;
    expect(await reconcileNotifications(sys.driver, [note(1), note(2)], sys.store)).toEqual({ scheduled: 0, cancelled: 0 });
    expect(sys.log).toEqual([]);
    expect([...sys.pending].sort()).toEqual([1, 2]);
  });

  it('cancels what is no longer planned, so closed items cannot fire', async () => {
    const sys = fakeSystem();
    await reconcileNotifications(sys.driver, [note(1), note(2), note(3)], sys.store);
    sys.log.length = 0;
    expect(await reconcileNotifications(sys.driver, [note(2)], sys.store)).toEqual({ scheduled: 0, cancelled: 2 });
    expect(sys.log).toEqual(['cancel:1,3']);
    expect([...sys.pending]).toEqual([2]);
    await reconcileNotifications(sys.driver, [], sys.store);
    expect(sys.pending.size).toBe(0);
  });

  it('re-schedules an item whose time or text changed, under the same id (no duplicate)', async () => {
    const sys = fakeSystem();
    await reconcileNotifications(sys.driver, [note(1)], sys.store);
    sys.log.length = 0;
    await reconcileNotifications(sys.driver, [note(1, { at: 1_900_000_999_999 })], sys.store);
    await reconcileNotifications(sys.driver, [note(1, { at: 1_900_000_999_999, body: 'مبلغ جدید' })], sys.store);
    expect(sys.log).toEqual(['schedule:1', 'schedule:1']);
    expect([...sys.pending]).toEqual([1]);
  });

  it('puts every alarm back on the first pass after a start (a restart or force-stop wiped them)', async () => {
    const sys = fakeSystem();
    await reconcileNotifications(sys.driver, [note(1), note(2)], sys.store);
    sys.pending.clear(); // the phone restarted: the system forgot the alarms, the app's record did not
    sys.log.length = 0;
    // without the flag the record says "already scheduled" and nothing would be restored
    await reconcileNotifications(sys.driver, [note(1), note(2)], sys.store);
    expect(sys.pending.size).toBe(0);
    await reconcileNotifications(sys.driver, [note(1), note(2)], sys.store, { rescheduleAll: true });
    expect(sys.log).toEqual(['schedule:1', 'schedule:2']);
    expect([...sys.pending].sort()).toEqual([1, 2]);
  });

  it('cancels only what is still ahead: a delivered notification is forgotten, not pulled from the shade', async () => {
    const sys = fakeSystem();
    const due = note(1, { at: 5_000 });
    const ahead = note(2, { at: 50_000 });
    await reconcileNotifications(sys.driver, [due, ahead], sys.store, { now: 1_000 });
    sys.log.length = 0;
    // later: #1 has fired (so it left the plan), #2 was completed by the user before its time
    await reconcileNotifications(sys.driver, [], sys.store, { now: 10_000 });
    expect(sys.log).toEqual(['cancel:2']);
    expect(sys.store.read()).toEqual({});
  });

  it('keeps an honest record when scheduling fails half-way', async () => {
    const sys = fakeSystem();
    const failing: NotificationDriver = {
      cancel: sys.driver.cancel,
      schedule: async (n) => {
        if (n.id === 2) throw new Error('system refused');
        await sys.driver.schedule(n);
      },
    };
    await expect(reconcileNotifications(failing, [note(1), note(2), note(3)], sys.store)).rejects.toThrow('system refused');
    expect(Object.keys(sys.store.read())).toEqual(['1']);
    // the next pass schedules exactly what is missing
    sys.log.length = 0;
    await reconcileNotifications(sys.driver, [note(1), note(2), note(3)], sys.store);
    expect(sys.log).toEqual(['schedule:2', 'schedule:3']);
  });

  it('ends with the system holding exactly the plan built from real data', async () => {
    const acc = (await db.accounts.toArray())[0];
    const ob = await createObligation({ direction: 'payable', counterpartyName: 'اجاره', amount: 800, dueDate: d(6) });
    await createTask({ title: 'پیگیری قرارداد', dueDate: d(2) });
    const sys = fakeSystem();
    await reconcileNotifications(sys.driver, await plan(), sys.store);
    expect([...sys.pending].sort()).toEqual((await plan()).map((n) => n.id).sort());

    await recordObligationPayment(ob.id, { amount: 800, date: today, accountId: acc.id });
    await reconcileNotifications(sys.driver, await plan(), sys.store);
    expect([...sys.pending].sort()).toEqual((await plan()).map((n) => n.id).sort());
    expect((await plan()).some((n) => n.key.startsWith('ob:'))).toBe(false);
  });
});

// ------------------------------------------------------------------ back button

function backEnv(over: Partial<BackEnvironment> = {}) {
  const calls: string[] = [];
  let clock = 1000;
  const env: BackEnvironment = {
    closeTopLayer: () => false,
    historyDepth: () => 0,
    goBack: () => calls.push('back'),
    path: () => '/dashboard',
    goHome: () => calls.push('home'),
    announceExit: () => calls.push('announce'),
    exit: () => calls.push('exit'),
    now: () => clock,
    ...over,
  };
  return { calls, press: createBackHandler(env), advance: (ms: number) => (clock += ms) };
}

describe('android back button', () => {
  it('closes an open layer before anything else', () => {
    let open = true;
    const b = backEnv({ closeTopLayer: () => (open ? ((open = false), true) : false), historyDepth: () => 3 });
    b.press();
    expect(b.calls).toEqual([]);
    b.press();
    expect(b.calls).toEqual(['back']);
  });

  it('goes back through in-app screens, then to the dashboard', () => {
    expect(runOnce({ historyDepth: () => 2, path: () => '/finance/accounts' })).toEqual(['back']);
    expect(runOnce({ historyDepth: () => 0, path: () => '/customers/abc' })).toEqual(['home']);
  });

  it('leaves the app only on a second press within the confirmation window', () => {
    const b = backEnv();
    b.press();
    expect(b.calls).toEqual(['announce']);
    b.advance(EXIT_CONFIRM_MS + 1);
    b.press();
    expect(b.calls).toEqual(['announce', 'announce']);
    b.advance(500);
    b.press();
    expect(b.calls).toEqual(['announce', 'announce', 'exit']);
  });

  it('asks the top-most dialog to close the way Escape does', () => {
    expect(closeTopLayerInDom()).toBe(false);
    const dialog = document.createElement('div');
    dialog.setAttribute('role', 'dialog');
    const field = document.createElement('input');
    dialog.appendChild(field);
    document.body.appendChild(dialog);
    field.focus();
    const seen = vi.fn();
    document.addEventListener('keydown', (e) => seen(e.key), { once: true });
    expect(closeTopLayerInDom()).toBe(true);
    expect(seen).toHaveBeenCalledWith('Escape');
    dialog.remove();
  });
});

function runOnce(over: Partial<BackEnvironment>) {
  const b = backEnv(over);
  b.press();
  return b.calls;
}

// ------------------------------------------------------------------ links that leave the app

describe('call, WhatsApp and web links on Android', () => {
  const origin = 'http://tauri.localhost';
  it('hands phone, WhatsApp, e-mail and other sites to the system', () => {
    expect(externalLinkTarget(phoneHref('0912 123 4567'), origin)).toBe('tel:09121234567');
    expect(externalLinkTarget(whatsappHref('0912 123 4567'), origin)).toBe('https://wa.me/989121234567');
    expect(externalLinkTarget('mailto:ali@example.ir', origin)).toBe('mailto:ali@example.ir');
    expect(externalLinkTarget('https://instagram.com/daftar', origin)).toBe('https://instagram.com/daftar');
  });
  it('leaves in-app links alone and ignores anything else', () => {
    expect(externalLinkTarget('/customers/abc', origin)).toBeNull();
    expect(externalLinkTarget('http://tauri.localhost/finance', origin)).toBeNull();
    expect(externalLinkTarget('#main', origin)).toBeNull();
    expect(externalLinkTarget(undefined, origin)).toBeNull();
    expect(externalLinkTarget('javascript:alert(1)', origin)).toBeNull();
    expect(externalLinkTarget('intent://scan/#Intent;scheme=zxing;end', origin)).toBeNull();
    expect(externalLinkTarget('file:///sdcard/x', origin)).toBeNull();
  });
});

// ------------------------------------------------------------------ export content

describe('files written on Android', () => {
  it('writes CSV as UTF-8 with a BOM, Persian text intact and amounts as plain integers', () => {
    const csv = toCsv(
      [{ name: 'فروش سایت, مرحله اول', amount: 12_500_000 }],
      [
        { header: 'شرح', value: (r) => r.name },
        { header: 'مبلغ', value: (r) => r.amount },
      ],
    );
    expect(csv.charCodeAt(0)).toBe(0xfeff);
    expect(csv).toBe('﻿شرح,مبلغ\r\n"فروش سایت, مرحله اول",12500000');
    const bytes = new TextEncoder().encode(csv);
    expect([...bytes.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
    expect(new TextDecoder('utf-8', { ignoreBOM: true }).decode(bytes)).toBe(csv);
  });
});
