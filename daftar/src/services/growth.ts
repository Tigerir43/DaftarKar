import type { GrowthActivity, GrowthGoal, GrowthOccurrence, ID, Priority } from '@/db/types';
import { resolveOccurrence } from '@/domain/growth';
import { todayISO } from '@/lib/dates';
import type { Frequency } from '@/lib/recurrence';
import { assert, clampInt, db, newId, now, optDate, optText, requireDate, requireText } from './base';

export interface GrowthActivityInput {
  title: string;
  description?: string;
  categoryId?: ID | null;
  frequency: Frequency;
  intervalDays?: number | null;
  nextDueDate: string;
  priority?: Priority;
  isActive?: boolean;
  notes?: string;
}

const FREQS: Frequency[] = ['daily', 'every_2_days', 'every_3_days', 'weekly', 'biweekly', 'monthly', 'custom'];

async function validate(input: GrowthActivityInput) {
  assert(FREQS.includes(input.frequency), 'دوره تکرار نامعتبر است.');
  if (input.categoryId) {
    const c = await db().categories.get(input.categoryId);
    assert(c && c.kind === 'growth', 'دسته فعالیت نامعتبر است.');
  }
  return {
    title: requireText(input.title, 'عنوان فعالیت', 200),
    description: optText(input.description, 2000),
    categoryId: input.categoryId || null,
    frequency: input.frequency,
    intervalDays: input.frequency === 'custom' ? clampInt(input.intervalDays, 1, 365, 7) : null,
    nextDueDate: requireDate(input.nextDueDate, 'تاریخ انجام بعدی'),
    priority: input.priority ?? 'medium',
    isActive: input.isActive ?? true,
    notes: optText(input.notes),
  };
}

export async function createGrowthActivity(input: GrowthActivityInput): Promise<GrowthActivity> {
  const data = await validate(input);
  const ts = now();
  const a: GrowthActivity = { id: newId(), ...data, createdAt: ts, updatedAt: ts, deletedAt: null };
  await db().growth_activities.add(a);
  return a;
}

export async function updateGrowthActivity(id: ID, input: GrowthActivityInput) {
  const data = await validate(input);
  await db().growth_activities.update(id, { ...data, updatedAt: now() });
}

export async function setGrowthActivityActive(id: ID, isActive: boolean) {
  const d = db();
  const a = await d.growth_activities.get(id);
  assert(a, 'فعالیت پیدا نشد.');
  const today = todayISO();
  // re-activating a long-paused activity should not produce a pile of overdue work
  const patch: Partial<GrowthActivity> = { isActive, updatedAt: now() };
  if (isActive && a.nextDueDate < today) patch.nextDueDate = today;
  await d.growth_activities.update(id, patch);
}

/**
 * One-click completion: records the occurrence in history and schedules the next one.
 * Returns the next due date.
 */
export async function resolveGrowthActivity(id: ID, outcome: 'done' | 'skipped' = 'done', note = '', today = todayISO()): Promise<string> {
  const d = db();
  return d.transaction('rw', [d.growth_activities, d.growth_occurrences], async () => {
    const a = await d.growth_activities.get(id);
    assert(a && !a.deletedAt, 'فعالیت پیدا نشد.');
    const { nextDueDate, records } = resolveOccurrence(a, today, outcome);
    const ts = now();
    const rows: GrowthOccurrence[] = records.map((r) => ({
      id: newId(),
      activityId: id,
      dueDate: r.dueDate,
      status: r.status,
      completedAt: r.status === 'done' ? ts : null,
      resolvedOn: today,
      note: r.status === outcome ? optText(note, 1000) : '',
      createdAt: ts,
      updatedAt: ts,
    }));
    await d.growth_occurrences.bulkAdd(rows);
    await d.growth_activities.update(id, { nextDueDate, updatedAt: ts });
    return nextDueDate;
  });
}

export async function undoOccurrence(occurrenceId: ID) {
  const d = db();
  await d.transaction('rw', [d.growth_activities, d.growth_occurrences], async () => {
    const o = await d.growth_occurrences.get(occurrenceId);
    assert(o, 'رکورد پیدا نشد.');
    const a = await d.growth_activities.get(o.activityId);
    await d.growth_occurrences.delete(occurrenceId);
    // roll the schedule back if this was the most recent resolution
    if (a && o.status !== 'missed') {
      const siblings = (await d.growth_occurrences.where('activityId').equals(a.id).toArray()).filter((x) => x.resolvedOn === o.resolvedOn && x.status === 'missed');
      for (const s of siblings) await d.growth_occurrences.delete(s.id);
      if (a.nextDueDate > o.dueDate) await d.growth_activities.update(a.id, { nextDueDate: o.dueDate, updatedAt: now() });
    }
  });
}

// ------------------------------------------------------------------ goals

export interface GrowthGoalInput {
  title: string;
  description?: string;
  targetValue: number;
  currentValue?: number;
  unit?: string;
  dueDate?: string | null;
  status?: GrowthGoal['status'];
}

function validateGoal(input: GrowthGoalInput) {
  assert(Number.isFinite(input.targetValue) && input.targetValue > 0, 'مقدار هدف باید بزرگ‌تر از صفر باشد.');
  const current = input.currentValue ?? 0;
  assert(Number.isFinite(current) && current >= 0, 'مقدار فعلی نامعتبر است.');
  return {
    title: requireText(input.title, 'عنوان هدف', 200),
    description: optText(input.description, 2000),
    targetValue: input.targetValue,
    currentValue: current,
    unit: optText(input.unit, 50),
    dueDate: optDate(input.dueDate, 'موعد هدف'),
    status: input.status ?? 'active',
  };
}

export async function createGrowthGoal(input: GrowthGoalInput): Promise<GrowthGoal> {
  const ts = now();
  const g: GrowthGoal = { id: newId(), ...validateGoal(input), createdAt: ts, updatedAt: ts, deletedAt: null };
  await db().growth_goals.add(g);
  return g;
}

export async function updateGrowthGoal(id: ID, input: GrowthGoalInput) {
  await db().growth_goals.update(id, { ...validateGoal(input), updatedAt: now() });
}

export async function incrementGoal(id: ID, delta: number) {
  const d = db();
  await d.transaction('rw', d.growth_goals, async () => {
    const g = await d.growth_goals.get(id);
    assert(g, 'هدف پیدا نشد.');
    const currentValue = Math.max(0, g.currentValue + delta);
    await d.growth_goals.update(id, {
      currentValue,
      status: currentValue >= g.targetValue && g.status === 'active' ? 'achieved' : g.status,
      updatedAt: now(),
    });
  });
}
