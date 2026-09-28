import type { ID, Priority, Reminder, ReminderEntityType, ReminderRepeat } from '@/db/types';
import { nextRepeatDate, relativeReminderDate } from '@/domain/reminders';
import { paidByInstallment } from '@/domain/obligations';
import { todayISO } from '@/lib/dates';
import { assert, clampInt, db, newId, now, optText, optTime, requireDate, requireText } from './base';

export interface ReminderInput {
  title: string;
  notes?: string;
  entityType?: ReminderEntityType;
  entityId?: ID | null;
  date: string;
  time?: string | null;
  offsetDays?: number | null;
  priority?: Priority;
  repeat?: ReminderRepeat;
}

function validate(input: ReminderInput) {
  return {
    title: requireText(input.title, 'عنوان یادآوری', 200),
    notes: optText(input.notes, 2000),
    entityType: input.entityType ?? 'generic',
    entityId: input.entityId ?? null,
    date: requireDate(input.date, 'تاریخ یادآوری'),
    time: optTime(input.time),
    offsetDays: input.offsetDays == null ? null : clampInt(input.offsetDays, 0, 365, 0),
    priority: input.priority ?? 'medium',
    repeat: input.repeat ?? 'none',
  };
}

export async function createReminder(input: ReminderInput): Promise<Reminder> {
  const ts = now();
  const r: Reminder = {
    id: newId(),
    ...validate(input),
    status: 'active',
    snoozedUntil: null,
    notifiedAt: null,
    completedAt: null,
    createdAt: ts,
    updatedAt: ts,
    deletedAt: null,
  };
  await db().reminders.add(r);
  return r;
}

export async function updateReminder(id: ID, input: ReminderInput) {
  await db().reminders.update(id, { ...validate(input), snoozedUntil: null, notifiedAt: null, updatedAt: now() });
}

/** Completes a reminder. Repeating reminders roll forward to their next date instead. */
export async function completeReminder(id: ID, today = todayISO()) {
  const d = db();
  await d.transaction('rw', d.reminders, async () => {
    const r = await d.reminders.get(id);
    assert(r, 'یادآوری پیدا نشد.');
    const next = nextRepeatDate(r.date, r.repeat, today);
    if (next) await d.reminders.update(id, { date: next, snoozedUntil: null, notifiedAt: null, updatedAt: now() });
    else await d.reminders.update(id, { status: 'done', completedAt: now(), updatedAt: now() });
  });
}

export async function dismissReminder(id: ID) {
  await db().reminders.update(id, { status: 'dismissed', updatedAt: now() });
}

export async function reactivateReminder(id: ID) {
  await db().reminders.update(id, { status: 'active', completedAt: null, notifiedAt: null, updatedAt: now() });
}

/** Snooze by minutes (e.g. 60 = one hour, 1440 = one day). */
export async function snoozeReminder(id: ID, minutes: number) {
  const until = new Date(Date.now() + minutes * 60000).toISOString();
  await db().reminders.update(id, { snoozedUntil: until, notifiedAt: null, updatedAt: now() });
}

export async function markReminderNotified(id: ID) {
  await db().reminders.update(id, { notifiedAt: now() });
}

export async function deleteReminder(id: ID) {
  await db().reminders.update(id, { deletedAt: now(), updatedAt: now() });
}

/** Keeps relative reminders ("N days before the deadline") aligned when an entity's due date changes. */
export async function syncRelativeReminders(entityType: ReminderEntityType, entityId: ID, dueDate: string | null) {
  const d = db();
  const list = await d.reminders.where('[entityType+entityId]').equals([entityType, entityId]).toArray();
  for (const r of list) {
    if (r.offsetDays == null || r.status !== 'active' || r.deletedAt) continue;
    if (!dueDate) continue;
    await d.reminders.update(r.id, { date: relativeReminderDate(dueDate, r.offsetDays), snoozedUntil: null, notifiedAt: null, updatedAt: now() });
  }
}

/**
 * Sets (or clears) the single relative reminder attached to an entity from a form's
 * "یادآوری" selector. offsetDays = null removes it.
 */
export async function setEntityReminder(
  entityType: ReminderEntityType,
  entityId: ID,
  title: string,
  dueDate: string | null,
  offsetDays: number | null,
  priority: Priority = 'medium',
) {
  const d = db();
  const existing = (await d.reminders.where('[entityType+entityId]').equals([entityType, entityId]).toArray()).find(
    (r) => r.offsetDays != null && !r.deletedAt && r.status === 'active',
  );
  if (offsetDays == null || !dueDate) {
    if (existing) await d.reminders.update(existing.id, { deletedAt: now(), updatedAt: now() });
    return;
  }
  const date = relativeReminderDate(dueDate, offsetDays);
  if (existing) {
    await d.reminders.update(existing.id, { title, date, offsetDays, priority, snoozedUntil: null, notifiedAt: null, updatedAt: now() });
  } else {
    await createReminder({ title, entityType, entityId, date, offsetDays, priority });
  }
}

/**
 * Moves an installment plan's relative reminder to its next unpaid installment.
 * Called after any change to payments or the schedule (new/edited/deleted/restored payment, date change).
 * When nothing is left to pay the reminder simply stops showing (see domain/links.ts).
 */
async function nextUnpaidInstallment(planId: ID) {
  const d = db();
  const insts = (await d.installments.where('planId').equals(planId).toArray()).sort((a, b) => a.seq - b.seq);
  const paid = paidByInstallment(await d.transactions.where('installmentId').anyOf(insts.map((i) => i.id)).toArray());
  return insts.find((i) => (paid.get(i.id) ?? 0) < i.amount) ?? null;
}

/** Sets (or clears) the plan's "N days before the next unpaid installment" reminder from the plan form. */
export async function setPlanReminder(planId: ID, title: string, offsetDays: number | null) {
  const next = await nextUnpaidInstallment(planId);
  await setEntityReminder('installment_plan', planId, title, next?.dueDate ?? null, next ? offsetDays : null, 'high');
}

export async function syncPlanReminder(planId: ID) {
  const d = db();
  const next = await nextUnpaidInstallment(planId);
  if (!next) return;
  const list = await d.reminders.where('[entityType+entityId]').equals(['installment_plan', planId]).toArray();
  for (const r of list) {
    if (r.offsetDays == null || r.deletedAt || r.status === 'dismissed') continue;
    const date = relativeReminderDate(next.dueDate, r.offsetDays);
    if (r.date === date) continue; // same installment — keep its state (e.g. already acknowledged)
    // a new installment is next: re-arm the reminder even if the previous one was marked done
    await d.reminders.update(r.id, { date, status: 'active', completedAt: null, snoozedUntil: null, notifiedAt: null, updatedAt: now() });
  }
}

export async function getEntityReminderOffset(entityType: ReminderEntityType, entityId: ID): Promise<number | null> {
  const list = await db().reminders.where('[entityType+entityId]').equals([entityType, entityId]).toArray();
  return list.find((r) => r.offsetDays != null && !r.deletedAt && r.status === 'active')?.offsetDays ?? null;
}
