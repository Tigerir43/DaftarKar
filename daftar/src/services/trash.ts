/**
 * Soft delete / restore / permanent delete for all trash-capable entities.
 * Permanent deletion detaches foreign keys that point at the removed row so no dangling
 * references remain (financial rows are never silently removed as a side effect).
 */
import type { Table } from 'dexie';
import type { DaftarDB } from '@/db/db';
import { UserError } from '@/lib/errors';
import { assert, db, logActivity, now } from './base';
import { restoreTransaction } from './finance';

export type TrashTable =
  | 'transactions'
  | 'obligations'
  | 'installment_plans'
  | 'customers'
  | 'leads'
  | 'follow_ups'
  | 'projects'
  | 'tasks'
  | 'reminders'
  | 'growth_activities'
  | 'growth_goals'
  | 'advertising_campaigns'
  | 'ideas'
  | 'ai_tools'
  | 'notes'
  | 'interactions';

export const TRASH_LABEL: Record<TrashTable, string> = {
  transactions: 'تراکنش',
  obligations: 'مطالبه / بدهی',
  installment_plans: 'طرح اقساط',
  customers: 'مشتری',
  leads: 'سرنخ',
  follow_ups: 'پیگیری',
  projects: 'پروژه',
  tasks: 'تسک',
  reminders: 'یادآوری',
  growth_activities: 'فعالیت رشد',
  growth_goals: 'هدف رشد',
  advertising_campaigns: 'کمپین',
  ideas: 'ایده',
  ai_tools: 'ابزار هوش مصنوعی',
  notes: 'یادداشت',
  interactions: 'سابقه ارتباط',
};

/** foreign keys that reference each table: [table, column] */
const REFERENCES: Partial<Record<TrashTable, [keyof DaftarDB, string][]>> = {
  customers: [
    ['transactions', 'customerId'],
    ['obligations', 'customerId'],
    ['installment_plans', 'customerId'],
    ['projects', 'customerId'],
    ['tasks', 'customerId'],
    ['notes', 'customerId'],
    ['follow_ups', 'customerId'],
    ['interactions', 'customerId'],
    ['leads', 'convertedCustomerId'],
  ],
  projects: [
    ['transactions', 'projectId'],
    ['obligations', 'projectId'],
    ['installment_plans', 'projectId'],
    ['tasks', 'projectId'],
    ['notes', 'projectId'],
    ['ideas', 'projectId'],
  ],
  leads: [
    ['customers', 'leadId'],
    ['follow_ups', 'leadId'],
    ['interactions', 'leadId'],
  ],
  obligations: [['transactions', 'obligationId']],
  advertising_campaigns: [
    ['transactions', 'campaignId'],
    ['leads', 'campaignId'],
    ['customers', 'campaignId'],
  ],
  ideas: [
    ['notes', 'ideaId'],
    ['tasks', 'ideaId'],
  ],
  tasks: [['ideas', 'taskId']],
};

const ENTITY_FOR: Partial<Record<TrashTable, string>> = {
  customers: 'customer',
  projects: 'project',
  leads: 'lead',
  tasks: 'task',
  ideas: 'idea',
  notes: 'note',
};

function table(name: TrashTable): Table<{ id: string; deletedAt: string | null }, string> {
  return db()[name] as unknown as Table<{ id: string; deletedAt: string | null }, string>;
}

export async function softDelete(name: TrashTable, id: string) {
  const d = db();
  await d.transaction('rw', [table(name), d.activity_log], async () => {
    const row = await table(name).get(id);
    assert(row, 'مورد پیدا نشد.');
    await table(name).update(id, { deletedAt: now() } as never);
    const entity = ENTITY_FOR[name];
    if (entity === 'customer' || entity === 'project' || entity === 'lead') {
      await logActivity({
        entityType: entity as 'customer',
        entityId: id,
        action: 'deleted',
        message: 'به سطل بازیافت منتقل شد',
        customerId: entity === 'customer' ? id : null,
        projectId: entity === 'project' ? id : null,
        leadId: entity === 'lead' ? id : null,
      });
    }
  });
}

export async function restore(name: TrashTable, id: string) {
  if (name === 'transactions') return restoreTransaction(id);
  const row = await table(name).get(id);
  assert(row, 'مورد پیدا نشد.');
  await table(name).update(id, { deletedAt: null } as never);
}

/** Reminder entity type for each trash table (reminders of a purged entity are removed with it). */
const REMINDER_ENTITY: Partial<Record<TrashTable, string>> = {
  tasks: 'task',
  projects: 'project',
  obligations: 'obligation',
  installment_plans: 'installment_plan',
  follow_ups: 'follow_up',
  customers: 'customer',
  leads: 'lead',
  growth_activities: 'growth',
};

/**
 * Permanently removes a row from the recycle bin.
 * Foreign keys pointing at it are set to null (financial rows are never deleted as a side effect,
 * so totals stay correct); rows that only exist *for* it are removed: its reminders, installments,
 * growth history, and follow-ups / communication history left with neither a customer nor a lead.
 */
export async function purge(name: TrashTable, id: string, opts: { ignoreMissing?: boolean } = {}) {
  const d = db();
  const refs = REFERENCES[name] ?? [];
  const tables = [table(name), ...refs.map(([t]) => d[t] as Table), d.installments, d.transactions, d.reminders, d.growth_occurrences, d.follow_ups, d.interactions];
  await d.transaction('rw', Array.from(new Set(tables)), async () => {
    const row = await table(name).get(id);
    if (!row && opts.ignoreMissing) return;
    assert(row, 'مورد پیدا نشد.');
    if (!row.deletedAt) throw new UserError('فقط موارد داخل سطل بازیافت را می‌توان برای همیشه حذف کرد.');
    for (const [t, col] of refs) {
      const tbl = d[t] as Table<Record<string, unknown>, string>;
      const rows = await tbl.filter((r) => r[col] === id).toArray();
      for (const r of rows) await tbl.update(r.id as string, { [col]: null });
    }
    if (name === 'customers' || name === 'leads') {
      // follow-ups / interactions that now belong to nobody
      await d.follow_ups.filter((f) => !f.customerId && !f.leadId).delete();
      await d.interactions.filter((i) => !i.customerId && !i.leadId).delete();
    }
    if (name === 'installment_plans') {
      const insts = await d.installments.where('planId').equals(id).toArray();
      for (const i of insts) {
        const linked = await d.transactions.where('installmentId').equals(i.id).toArray();
        for (const t of linked) await d.transactions.update(t.id, { installmentId: null });
      }
      await d.installments.where('planId').equals(id).delete();
    }
    if (name === 'growth_activities') await d.growth_occurrences.where('activityId').equals(id).delete();
    const entityType = REMINDER_ENTITY[name];
    if (entityType) await d.reminders.where('[entityType+entityId]').equals([entityType, id]).delete();
    await table(name).delete(id);
  });
}

export interface TrashItem {
  table: TrashTable;
  id: string;
  title: string;
  deletedAt: string;
}

export async function emptyTrash(items: TrashItem[]) {
  // an item may already have been removed as a dependency of an earlier one
  for (const it of items) await purge(it.table, it.id, { ignoreMissing: true });
}
