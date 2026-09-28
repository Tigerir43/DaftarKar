import Dexie, { type Table } from 'dexie';
import type {
  Account,
  ActivityLogEntry,
  AdChannel,
  AiTool,
  AppSettings,
  BackupRecord,
  Campaign,
  Category,
  Customer,
  FollowUp,
  GrowthActivity,
  GrowthGoal,
  GrowthOccurrence,
  Idea,
  Installment,
  InstallmentPlan,
  Interaction,
  Lead,
  Note,
  NotificationState,
  Obligation,
  Project,
  Reminder,
  Snapshot,
  Task,
  Transaction,
} from './types';

/**
 * Local-first relational database on top of IndexedDB (via Dexie).
 *
 * Schema conventions:
 *  - tables are snake_case plural nouns
 *  - `id` is the primary key (UUID string) — portable across devices for future sync
 *  - every foreign key column (`…Id`) is indexed
 *  - `&` marks a unique index, `[a+b]` a compound index
 *
 * Migrations: add a new `this.version(n).stores({...}).upgrade(tx => …)` block —
 * never edit an existing version once released.
 */
export class DaftarDB extends Dexie {
  app_settings!: Table<AppSettings, string>;
  categories!: Table<Category, string>;
  accounts!: Table<Account, string>;
  transactions!: Table<Transaction, string>;
  obligations!: Table<Obligation, string>;
  installment_plans!: Table<InstallmentPlan, string>;
  installments!: Table<Installment, string>;
  customers!: Table<Customer, string>;
  leads!: Table<Lead, string>;
  interactions!: Table<Interaction, string>;
  follow_ups!: Table<FollowUp, string>;
  projects!: Table<Project, string>;
  tasks!: Table<Task, string>;
  reminders!: Table<Reminder, string>;
  growth_activities!: Table<GrowthActivity, string>;
  growth_occurrences!: Table<GrowthOccurrence, string>;
  growth_goals!: Table<GrowthGoal, string>;
  advertising_channels!: Table<AdChannel, string>;
  advertising_campaigns!: Table<Campaign, string>;
  ideas!: Table<Idea, string>;
  ai_tools!: Table<AiTool, string>;
  notes!: Table<Note, string>;
  activity_log!: Table<ActivityLogEntry, string>;
  notification_state!: Table<NotificationState, string>;
  backup_history!: Table<BackupRecord, string>;
  snapshots!: Table<Snapshot, string>;

  constructor(name: string) {
    super(name);
    this.version(1).stores({
      app_settings: 'id',
      categories: 'id, kind, &[kind+name], order',
      accounts: 'id, &name, type, isActive, order',
      transactions:
        'id, type, date, accountId, toAccountId, categoryId, customerId, projectId, campaignId, obligationId, installmentId, deletedAt, [type+date]',
      obligations: 'id, direction, customerId, projectId, dueDate, deletedAt',
      installment_plans: 'id, direction, customerId, projectId, firstDueDate, deletedAt',
      installments: 'id, planId, dueDate, &[planId+seq]',
      customers: 'id, fullName, mobile, typeId, sourceChannelId, campaignId, leadId, createdAt, deletedAt',
      leads: 'id, name, phone, status, sourceChannelId, campaignId, convertedCustomerId, initialContactDate, deletedAt',
      interactions: 'id, customerId, leadId, date',
      follow_ups: 'id, customerId, leadId, dueDate, status, deletedAt',
      projects: 'id, name, customerId, serviceTypeId, status, priority, deadline, deletedAt',
      tasks: 'id, projectId, customerId, categoryId, ideaId, dueDate, status, priority, deletedAt',
      reminders: 'id, [entityType+entityId], date, status, deletedAt',
      growth_activities: 'id, categoryId, nextDueDate, isActive, deletedAt',
      growth_occurrences: 'id, activityId, dueDate, status, resolvedOn',
      growth_goals: 'id, status, deletedAt',
      advertising_channels: 'id, &name, isActive, order',
      advertising_campaigns: 'id, channelId, status, startDate, deletedAt',
      ideas: 'id, categoryId, status, priority, projectId, taskId, deletedAt',
      ai_tools: 'id, name, categoryId, favorite, pricingType, isActive, deletedAt',
      notes: 'id, categoryId, customerId, projectId, ideaId, pinned, updatedAt, deletedAt',
      activity_log: 'id, at, [entityType+entityId], customerId, projectId, leadId',
      notification_state: 'key',
      backup_history: 'id, at',
      snapshots: 'id, at',
    });
  }
}

/** Tables that hold business data (included in backups, cleared on reset). */
export const DATA_TABLES = [
  'app_settings',
  'categories',
  'accounts',
  'transactions',
  'obligations',
  'installment_plans',
  'installments',
  'customers',
  'leads',
  'interactions',
  'follow_ups',
  'projects',
  'tasks',
  'reminders',
  'growth_activities',
  'growth_occurrences',
  'growth_goals',
  'advertising_channels',
  'advertising_campaigns',
  'ideas',
  'ai_tools',
  'notes',
  'activity_log',
  'notification_state',
] as const;

export type DataTableName = (typeof DATA_TABLES)[number];

export const DB_SCHEMA_VERSION = 1;

export type AppMode = 'real' | 'demo';
const MODE_KEY = 'daftar.mode';

export function getAppMode(): AppMode {
  try {
    return localStorage.getItem(MODE_KEY) === 'demo' ? 'demo' : 'real';
  } catch {
    return 'real';
  }
}

export function setAppMode(mode: AppMode) {
  try {
    localStorage.setItem(MODE_KEY, mode);
  } catch {
    /* storage unavailable – mode stays in memory only */
  }
}

/** Real user data and demo data live in two completely separate databases. */
export function dbNameForMode(mode: AppMode) {
  return mode === 'demo' ? 'daftar-demo' : 'daftar';
}

let current: DaftarDB | null = null;

export function getDb(): DaftarDB {
  if (!current) current = new DaftarDB(dbNameForMode(getAppMode()));
  return current;
}

/** Used by tests and mode switching. */
export function setDb(db: DaftarDB) {
  current = db;
}
