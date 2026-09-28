import type { Table } from 'dexie';
import { getDb, type DaftarDB } from '@/db/db';
import type { ActivityLogEntry, ID } from '@/db/types';
import { isISODate, isValidTime } from '@/lib/dates';
import { UserError } from '@/lib/errors';
import { newId } from '@/lib/id';
import { isValidAmount } from '@/lib/money';

export const db = (): DaftarDB => getDb();
export const now = () => new Date().toISOString();
export { newId };

export function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new UserError(message);
}

export function requireText(value: string | null | undefined, label: string, max = 500): string {
  const v = (value ?? '').trim();
  assert(v.length > 0, `${label} را وارد کنید.`);
  assert(v.length <= max, `${label} بیش از حد طولانی است.`);
  return v;
}

export function optText(value: string | null | undefined, max = 20000): string {
  const v = (value ?? '').trim();
  assert(v.length <= max, 'متن وارد شده بیش از حد طولانی است.');
  return v;
}

export function requireAmount(value: unknown, label = 'مبلغ'): number {
  assert(isValidAmount(value), `${label} باید عددی صحیح و بزرگ‌تر از صفر باشد.`);
  return value as number;
}

export function optAmount(value: unknown, label = 'مبلغ'): number | null {
  if (value == null || value === '') return null;
  assert(isValidAmount(value, { allowZero: true }), `${label} نامعتبر است.`);
  return value as number;
}

export function requireDate(value: unknown, label = 'تاریخ'): string {
  assert(isISODate(value), `${label} نامعتبر است.`);
  return value as string;
}

export function optDate(value: unknown, label = 'تاریخ'): string | null {
  if (value == null || value === '') return null;
  return requireDate(value, label);
}

export function optTime(value: unknown): string | null {
  if (value == null || value === '') return null;
  assert(typeof value === 'string' && isValidTime(value), 'ساعت نامعتبر است (مثال: ۱۴:۳۰).');
  return value as string;
}

/** Referential integrity: the referenced row must exist and must not be in the recycle bin. */
export async function requireRef<T extends { deletedAt?: string | null }>(
  table: Table<T, string>,
  id: ID | null | undefined,
  label: string,
): Promise<ID | null> {
  if (!id) return null;
  const row = await table.get(id);
  assert(row && !row.deletedAt, `${label} انتخاب‌شده وجود ندارد یا حذف شده است.`);
  return id;
}

export async function logActivity(entry: Omit<ActivityLogEntry, 'id' | 'at' | 'customerId' | 'projectId' | 'leadId'> & Partial<Pick<ActivityLogEntry, 'customerId' | 'projectId' | 'leadId' | 'at'>>) {
  await db().activity_log.add({
    id: newId(),
    at: entry.at ?? now(),
    customerId: entry.customerId ?? null,
    projectId: entry.projectId ?? null,
    leadId: entry.leadId ?? null,
    entityType: entry.entityType,
    entityId: entry.entityId,
    action: entry.action,
    message: entry.message,
  });
}

export function clampInt(n: unknown, min: number, max: number, fallback: number): number {
  const v = typeof n === 'number' && Number.isFinite(n) ? Math.round(n) : fallback;
  return Math.max(min, Math.min(max, v));
}
