import type { Table } from 'dexie';
import { DATA_TABLES, DB_SCHEMA_VERSION, getAppMode, type DataTableName } from '@/db/db';
import { ensureDefaults } from '@/db/defaults';
import { formatJalaliShort, todayISO } from '@/lib/dates';
import { toEnDigits } from '@/lib/digits';
import { UserError } from '@/lib/errors';
import { db, newId, now } from './base';
import { TABLE_SCHEMAS } from './backupSchema';

export const BACKUP_APP_ID = 'daftar-business-manager';
export const BACKUP_FORMAT = 1;

export interface BackupFile {
  app: typeof BACKUP_APP_ID;
  format: number;
  schemaVersion: number;
  exportedAt: string;
  mode: 'real' | 'demo';
  counts: Record<string, number>;
  tables: Record<DataTableName, unknown[]>;
}

export async function exportBackup(): Promise<BackupFile> {
  const d = db();
  const tables = {} as Record<DataTableName, unknown[]>;
  const counts: Record<string, number> = {};
  await d.transaction('r', DATA_TABLES.map((t) => d[t] as Table), async () => {
    for (const t of DATA_TABLES) {
      tables[t] = await (d[t] as Table).toArray();
      counts[t] = tables[t].length;
    }
  });
  return { app: BACKUP_APP_ID, format: BACKUP_FORMAT, schemaVersion: DB_SCHEMA_VERSION, exportedAt: now(), mode: getAppMode(), counts, tables };
}

export function backupFileName(): string {
  return `daftar-backup-${toEnDigits(formatJalaliShort(todayISO())).replace(/\//g, '-')}.json`;
}

export async function exportBackupJson(): Promise<{ json: string; fileName: string; records: number }> {
  const data = await exportBackup();
  const json = JSON.stringify(data, null, 1);
  const fileName = backupFileName();
  const records = Object.values(data.counts).reduce((a, b) => a + b, 0);
  await db().backup_history.add({ id: newId(), at: now(), kind: 'export', fileName, size: json.length, recordCount: records, note: '' });
  return { json, fileName, records };
}

export interface ValidationResult {
  ok: boolean;
  errors: string[];
  warnings: string[];
  counts: Record<string, number>;
  exportedAt?: string;
  data?: BackupFile;
}

/** foreign keys checked during import: table → [column, referenced table] */
const FK: Partial<Record<DataTableName, [string, DataTableName][]>> = {
  transactions: [
    ['accountId', 'accounts'],
    ['toAccountId', 'accounts'],
    ['categoryId', 'categories'],
    ['customerId', 'customers'],
    ['projectId', 'projects'],
    ['campaignId', 'advertising_campaigns'],
    ['obligationId', 'obligations'],
    ['installmentId', 'installments'],
  ],
  obligations: [
    ['customerId', 'customers'],
    ['projectId', 'projects'],
  ],
  installment_plans: [
    ['customerId', 'customers'],
    ['projectId', 'projects'],
  ],
  installments: [['planId', 'installment_plans']],
  customers: [
    ['typeId', 'categories'],
    ['sourceChannelId', 'advertising_channels'],
    ['campaignId', 'advertising_campaigns'],
    ['leadId', 'leads'],
  ],
  leads: [
    ['sourceChannelId', 'advertising_channels'],
    ['campaignId', 'advertising_campaigns'],
    ['convertedCustomerId', 'customers'],
  ],
  interactions: [
    ['customerId', 'customers'],
    ['leadId', 'leads'],
  ],
  follow_ups: [
    ['customerId', 'customers'],
    ['leadId', 'leads'],
  ],
  projects: [
    ['customerId', 'customers'],
    ['serviceTypeId', 'categories'],
  ],
  tasks: [
    ['projectId', 'projects'],
    ['customerId', 'customers'],
    ['categoryId', 'categories'],
    ['ideaId', 'ideas'],
  ],
  growth_activities: [['categoryId', 'categories']],
  growth_occurrences: [['activityId', 'growth_activities']],
  advertising_campaigns: [['channelId', 'advertising_channels']],
  ideas: [
    ['categoryId', 'categories'],
    ['projectId', 'projects'],
    ['taskId', 'tasks'],
  ],
  ai_tools: [['categoryId', 'categories']],
  notes: [
    ['categoryId', 'categories'],
    ['customerId', 'customers'],
    ['projectId', 'projects'],
    ['ideaId', 'ideas'],
  ],
};

/** Columns whose dangling reference makes a row unusable (row is dropped instead of nulled). */
const REQUIRED_FK: Partial<Record<DataTableName, string[]>> = {
  transactions: ['accountId'],
  installments: ['planId'],
  growth_occurrences: ['activityId'],
};

/** Validates a parsed backup file: envelope, every row against its schema, uniqueness and relationships. */
export function validateBackup(raw: unknown): ValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const counts: Record<string, number> = {};
  if (!raw || typeof raw !== 'object') return { ok: false, errors: ['فایل انتخاب‌شده ساختار پشتیبان معتبر ندارد.'], warnings, counts };
  const f = raw as Partial<BackupFile>;
  if (f.app !== BACKUP_APP_ID) return { ok: false, errors: ['این فایل، پشتیبان «دفتر کار» نیست.'], warnings, counts };
  if (typeof f.format !== 'number' || f.format > BACKUP_FORMAT)
    return { ok: false, errors: ['نسخه فایل پشتیبان جدیدتر از این برنامه است. ابتدا برنامه را به‌روزرسانی کنید.'], warnings, counts };
  if (!f.tables || typeof f.tables !== 'object') return { ok: false, errors: ['جدول‌های داده در فایل پیدا نشد.'], warnings, counts };

  const clean = {} as Record<DataTableName, Record<string, unknown>[]>;
  for (const t of DATA_TABLES) {
    const rows = (f.tables as Record<string, unknown>)[t];
    if (rows == null) {
      clean[t] = [];
      warnings.push(`جدول «${t}» در فایل وجود ندارد و خالی در نظر گرفته می‌شود.`);
      continue;
    }
    if (!Array.isArray(rows)) {
      errors.push(`جدول «${t}» ساختار نادرست دارد.`);
      continue;
    }
    const schema = TABLE_SCHEMAS[t];
    const parsed: Record<string, unknown>[] = [];
    const keyField = t === 'notification_state' ? 'key' : 'id';
    const seen = new Set<string>();
    rows.forEach((row, i) => {
      const r = schema.safeParse(row);
      if (!r.success) {
        if (errors.length < 15) {
          const issue = r.error.issues[0];
          errors.push(`ردیف ${i + 1} جدول «${t}» نامعتبر است (${issue.path.join('.') || 'ساختار'}: ${issue.message}).`);
        }
        return;
      }
      const key = (r.data as Record<string, string>)[keyField];
      if (seen.has(key)) {
        errors.push(`شناسه تکراری در جدول «${t}».`);
        return;
      }
      seen.add(key);
      parsed.push(r.data as Record<string, unknown>);
    });
    clean[t] = parsed;
    counts[t] = parsed.length;
  }
  if (errors.length) return { ok: false, errors, warnings, counts };

  // uniqueness constraints mirrored from the DB schema
  const uniq = (t: DataTableName, key: (r: Record<string, unknown>) => string, label: string) => {
    const s = new Set<string>();
    for (const r of clean[t]) {
      const k = key(r);
      if (s.has(k)) errors.push(`${label} تکراری: ${k.split('|').pop()}`);
      s.add(k);
    }
  };
  uniq('categories', (r) => `${r.kind}|${r.name}`, 'نام دسته');
  uniq('accounts', (r) => String(r.name), 'نام حساب');
  uniq('advertising_channels', (r) => String(r.name), 'نام کانال');
  uniq('installments', (r) => `${r.planId}|${r.seq}`, 'شماره قسط');
  if (errors.length) return { ok: false, errors, warnings, counts };

  // relationships
  const ids = Object.fromEntries(DATA_TABLES.map((t) => [t, new Set(clean[t].map((r) => r.id as string))])) as Record<DataTableName, Set<string>>;
  let nulled = 0;
  let dropped = 0;
  for (const t of Object.keys(FK) as DataTableName[]) {
    const required = REQUIRED_FK[t] ?? [];
    clean[t] = clean[t].filter((r) => {
      for (const [col, ref] of FK[t]!) {
        const v = r[col] as string | null;
        if (v && !ids[ref].has(v)) {
          if (required.includes(col)) {
            dropped++;
            return false;
          }
          r[col] = null;
          nulled++;
        }
      }
      return true;
    });
    counts[t] = clean[t].length;
  }
  if (nulled) warnings.push(`${nulled} ارتباط به رکوردهای ناموجود اشاره داشت و حذف شد.`);
  if (dropped) warnings.push(`${dropped} رکورد به دلیل وابستگی به داده ناموجود کنار گذاشته شد.`);
  if (!clean.app_settings.length) warnings.push('تنظیمات در فایل نیست؛ تنظیمات پیش‌فرض استفاده می‌شود.');

  return {
    ok: true,
    errors,
    warnings,
    counts,
    exportedAt: f.exportedAt,
    data: { ...(f as BackupFile), tables: clean as Record<DataTableName, unknown[]> },
  };
}

export function parseBackupText(text: string): ValidationResult {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, errors: ['فایل قابل خواندن نیست (JSON نامعتبر).'], warnings: [], counts: {} };
  }
  return validateBackup(raw);
}

/** Saves a restorable snapshot of the current data (kept locally, last 3). */
export async function takeSnapshot(reason: string) {
  const d = db();
  const data = await exportBackup();
  await d.snapshots.add({ id: newId(), at: now(), reason, data: JSON.stringify(data) });
  const all = await d.snapshots.orderBy('at').toArray();
  for (const s of all.slice(0, Math.max(0, all.length - 3))) await d.snapshots.delete(s.id);
}

/**
 * Restores a validated backup.
 *  - replace: current data is fully replaced by the backup
 *  - merge:   rows are upserted by id; existing rows not in the backup are kept
 * A snapshot of the current data is saved first so the restore can be undone.
 */
export async function importBackup(result: ValidationResult, mode: 'replace' | 'merge', fileName = 'backup.json') {
  if (!result.ok || !result.data) throw new UserError('فایل پشتیبان معتبر نیست.');
  await takeSnapshot(mode === 'replace' ? 'پیش از بازیابی کامل' : 'پیش از ادغام پشتیبان');
  const d = db();
  const tables = result.data.tables;
  // One transaction: if anything fails, IndexedDB rolls back and the current data is untouched.
  await d.transaction('rw', DATA_TABLES.map((t) => d[t] as Table), async () => {
    if (mode === 'replace') {
      for (const t of DATA_TABLES) {
        const tbl = d[t] as Table;
        const rows = tables[t] ?? [];
        await tbl.clear();
        if (rows.length) await tbl.bulkAdd(rows);
      }
      return;
    }
    const incoming = await prepareMerge(tables as Record<DataTableName, Row[]>);
    for (const t of DATA_TABLES) {
      // merging never overwrites the current preferences
      if (t === 'app_settings') continue;
      const rows = incoming[t];
      if (rows.length) await (d[t] as Table).bulkPut(rows);
    }
  });
  if (mode === 'replace' && !(tables.app_settings ?? []).length) await ensureDefaults(d);
  const records = Object.values(result.counts).reduce((a, b) => a + b, 0);
  await d.backup_history.add({ id: newId(), at: now(), kind: 'import', fileName, size: 0, recordCount: records, note: mode === 'replace' ? 'جایگزینی کامل' : 'ادغام' });
}

type Row = Record<string, unknown> & { id?: string };

/** Unique keys mirrored from the DB schema. Incoming rows that clash are mapped onto the existing row. */
const UNIQUE_KEYS: Partial<Record<DataTableName, (r: Row) => string>> = {
  categories: (r) => `${r.kind}|${r.name}`,
  accounts: (r) => String(r.name),
  advertising_channels: (r) => String(r.name),
  installments: (r) => `${r.planId}|${r.seq}`,
};

/**
 * Prepares backup rows for a merge. Rows are upserted by id (so importing the same backup twice
 * creates no duplicates). When an incoming account/category/channel/installment has the same unique
 * key as an existing row with a different id (e.g. a backup from another device), it is not inserted;
 * instead every foreign key pointing at it is rewritten to the existing row, so no transaction or
 * record is left pointing at a missing account or category.
 */
async function prepareMerge(tables: Record<DataTableName, Row[]>): Promise<Record<DataTableName, Row[]>> {
  const d = db();
  const remap = new Map<string, string>();
  const dropped = new Set<string>();
  for (const [t, keyOf] of Object.entries(UNIQUE_KEYS) as [DataTableName, (r: Row) => string][]) {
    const existing = (await (d[t] as Table).toArray()) as Row[];
    const owner = new Map(existing.map((r) => [keyOf(r), r.id as string]));
    for (const r of tables[t] ?? []) {
      const o = owner.get(keyOf(r));
      if (o && o !== r.id) {
        remap.set(r.id as string, o);
        dropped.add(`${t}:${r.id}`);
      }
    }
  }
  const out = {} as Record<DataTableName, Row[]>;
  for (const t of DATA_TABLES) {
    const fks = FK[t] ?? [];
    out[t] = (tables[t] ?? [])
      .filter((r) => !dropped.has(`${t}:${r.id}`))
      .map((r) => {
        if (!fks.length) return r;
        const copy = { ...r };
        for (const [col] of fks) {
          const v = copy[col];
          if (typeof v === 'string' && remap.has(v)) copy[col] = remap.get(v);
        }
        return copy;
      });
  }
  return out;
}

export async function listSnapshots() {
  return (await db().snapshots.orderBy('at').reverse().toArray()).map((s) => ({ id: s.id, at: s.at, reason: s.reason, size: s.data.length }));
}

export async function restoreSnapshot(id: string) {
  const s = await db().snapshots.get(id);
  if (!s) throw new UserError('نسخه ذخیره‌شده پیدا نشد.');
  const v = parseBackupText(s.data);
  if (!v.ok) throw new UserError('نسخه ذخیره‌شده آسیب دیده است.');
  await importBackup(v, 'replace', 'بازگردانی نسخه خودکار');
}

/** Removes all business data (settings and defaults are re-created). */
export async function wipeAllData() {
  const d = db();
  await takeSnapshot('پیش از پاک‌کردن همه داده‌ها');
  await d.transaction('rw', DATA_TABLES.map((t) => d[t] as Table), async () => {
    for (const t of DATA_TABLES) await (d[t] as Table).clear();
  });
}
