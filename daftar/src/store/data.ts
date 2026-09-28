import { liveQuery, type Subscription } from 'dexie';
import { create } from 'zustand';
import { DATA_TABLES, type DaftarDB, type DataTableName } from '@/db/db';
import { defaultSettings } from '@/db/defaults';
import type { AppSettings, BackupRecord } from '@/db/types';
import { logger } from '@/lib/logger';

type RowOf<K extends DataTableName> = DaftarDB[K] extends import('dexie').Table<infer R, string> ? R : never;

export type TablesState = { [K in DataTableName]: RowOf<K>[] } & { backup_history: BackupRecord[] };

const SYNCED = [...DATA_TABLES, 'backup_history'] as const;
type SyncedTable = (typeof SYNCED)[number];

interface DataState extends TablesState {
  loaded: Partial<Record<SyncedTable, boolean>>;
  ready: boolean;
  error: string | null;
}

const empty = Object.fromEntries(SYNCED.map((t) => [t, []])) as unknown as TablesState;

export const useData = create<DataState>(() => ({
  ...empty,
  loaded: {},
  ready: false,
  error: null,
}));

let subs: Subscription[] = [];

/**
 * Mirrors every table into memory and keeps it up-to-date with Dexie live queries.
 * Any write anywhere (forms, services, imports, other tabs) propagates automatically,
 * so every screen always computes from the same, current data.
 */
export function startDataSync(db: DaftarDB) {
  stopDataSync();
  useData.setState({ ...empty, loaded: {}, ready: false, error: null });
  for (const table of SYNCED) {
    const sub = liveQuery(() => (db[table] as import('dexie').Table<unknown, string>).toArray()).subscribe({
      next: (rows) => {
        useData.setState((s) => {
          const loaded = { ...s.loaded, [table]: true };
          const ready = SYNCED.every((t) => loaded[t]);
          return { [table]: rows, loaded, ready } as Partial<DataState>;
        });
      },
      error: (err) => {
        logger.error(`خطا در خواندن جدول ${table}`, err);
        useData.setState({ error: 'خواندن اطلاعات از پایگاه داده ممکن نشد.' });
      },
    });
    subs.push(sub);
  }
}

export function stopDataSync() {
  subs.forEach((s) => s.unsubscribe());
  subs = [];
}

export function useSettings(): AppSettings {
  return useData((s) => s.app_settings[0]) ?? FALLBACK_SETTINGS;
}

const FALLBACK_SETTINGS = defaultSettings();

// ---- id → row map cache (computed once per array identity) ----
const mapCache = new WeakMap<object, Map<string, unknown>>();
export function indexById<T extends { id: string }>(rows: T[]): Map<string, T> {
  let m = mapCache.get(rows) as Map<string, T> | undefined;
  if (!m) {
    m = new Map(rows.map((r) => [r.id, r]));
    mapCache.set(rows, m as Map<string, unknown>);
  }
  return m;
}

export function useById<K extends DataTableName>(table: K): Map<string, RowOf<K>> {
  const rows = useData((s) => s[table]) as unknown as (RowOf<K> & { id: string })[];
  return indexById(rows) as Map<string, RowOf<K>>;
}

/** Non-deleted rows (cached per array identity). */
const aliveCache = new WeakMap<object, unknown[]>();
export function alive<T extends { deletedAt?: string | null }>(rows: T[]): T[] {
  let a = aliveCache.get(rows) as T[] | undefined;
  if (!a) {
    a = rows.filter((r) => !r.deletedAt);
    aliveCache.set(rows, a);
  }
  return a;
}

export function useAlive<K extends DataTableName>(table: K): RowOf<K>[] {
  const rows = useData((s) => s[table]) as unknown as (RowOf<K> & { deletedAt?: string | null })[];
  return alive(rows) as RowOf<K>[];
}

/** Snapshot accessor for non-React code (services, notifications). */
export function getData(): TablesState {
  return useData.getState();
}
