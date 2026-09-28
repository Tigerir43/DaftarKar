/**
 * Domain entity types. Every table row has a stable string id (UUID) and timestamps.
 * Relationships are expressed as foreign-key id fields (…Id) which are indexed in the
 * database schema and validated by the service layer (see services/integrity.ts).
 * Money fields are integers in تومان. Calendar dates are ISO `YYYY-MM-DD` strings.
 */
import type { Frequency } from '@/lib/recurrence';

export type ID = string;
export type ISODate = string;
export type ISODateTime = string;

export interface BaseEntity {
  id: ID;
  createdAt: ISODateTime;
  updatedAt: ISODateTime;
}

/** Soft-deleted rows are moved to the recycle bin (سطل بازیافت) and can be restored. */
export interface SoftDeletable {
  deletedAt: ISODateTime | null;
}

export type Priority = 'low' | 'medium' | 'high' | 'urgent';

// ---------------------------------------------------------------- settings & lookups

export type CategoryKind =
  | 'income'
  | 'expense'
  | 'project'
  | 'customerType'
  | 'growth'
  | 'aiTool'
  | 'idea'
  | 'note'
  | 'task';

export interface Category extends BaseEntity {
  kind: CategoryKind;
  name: string;
  color: string | null;
  order: number;
  archived: boolean;
}

export interface ReminderDefaults {
  customerFollowUpDays: number;
  leadFollowUpDays: number;
  paymentDaysBefore: number;
  installmentDaysBefore: number;
  projectDaysBefore: number;
  taskDaysBefore: number;
  upcomingWindowDays: number;
}

export interface AppSettings {
  id: 'app';
  currencyLabel: string;
  digitStyle: 'fa' | 'en';
  dateFormat: 'long' | 'short';
  theme: 'light' | 'dark' | 'system';
  density: 'comfortable' | 'compact';
  fontScale: 'sm' | 'md' | 'lg';
  defaultIncomeCategoryId: ID | null;
  defaultExpenseCategoryId: ID | null;
  defaultAccountId: ID | null;
  /** Expense category counted as advertising spend (in addition to campaign-linked expenses). */
  advertisingCategoryId: ID | null;
  reminders: ReminderDefaults;
  systemNotifications: boolean;
  onboardingDismissed: boolean;
  updatedAt: ISODateTime;
}

// ---------------------------------------------------------------- finance

export type AccountType = 'bank' | 'card' | 'cash' | 'crypto' | 'other';

export interface Account extends BaseEntity {
  name: string;
  type: AccountType;
  /** Balance at the moment the account was added. Current balance = opening + transactions. */
  openingBalance: number;
  description: string;
  isActive: boolean;
  order: number;
}

export type TransactionType = 'income' | 'expense' | 'transfer';

export interface Transaction extends BaseEntity, SoftDeletable {
  type: TransactionType;
  amount: number;
  date: ISODate;
  /** income → destination, expense → source, transfer → source */
  accountId: ID;
  /** transfer destination */
  toAccountId: ID | null;
  categoryId: ID | null;
  description: string;
  /** free-text payer / payee (e.g. income source) */
  counterparty: string;
  customerId: ID | null;
  projectId: ID | null;
  campaignId: ID | null;
  obligationId: ID | null;
  installmentId: ID | null;
  referenceNumber: string;
  notes: string;
}

export type Direction = 'receivable' | 'payable';

/** A receivable (مطالبه) or payable (بدهی). Paid amount is derived from linked transactions. */
export interface Obligation extends BaseEntity, SoftDeletable {
  direction: Direction;
  title: string;
  counterpartyName: string;
  customerId: ID | null;
  projectId: ID | null;
  amount: number;
  dueDate: ISODate | null;
  notes: string;
  cancelledAt: ISODateTime | null;
}

export type InstallmentRecurrence = 'monthly' | 'weekly' | 'biweekly' | 'custom';

export interface InstallmentPlan extends BaseEntity, SoftDeletable {
  direction: Direction;
  title: string;
  counterpartyName: string;
  customerId: ID | null;
  projectId: ID | null;
  totalAmount: number;
  count: number;
  firstDueDate: ISODate;
  recurrence: InstallmentRecurrence;
  intervalDays: number | null;
  notes: string;
  cancelledAt: ISODateTime | null;
}

/** Generated automatically from an InstallmentPlan. Paid amount derives from linked transactions. */
export interface Installment extends BaseEntity {
  planId: ID;
  seq: number;
  amount: number;
  dueDate: ISODate;
}

// ---------------------------------------------------------------- CRM

export interface Customer extends BaseEntity, SoftDeletable {
  fullName: string;
  mobile: string;
  phone2: string;
  businessName: string;
  city: string;
  instagram: string;
  whatsapp: string;
  email: string;
  typeId: ID | null;
  sourceChannelId: ID | null;
  campaignId: ID | null;
  leadId: ID | null;
  notes: string;
  lastContactDate: ISODate | null;
  archivedAt: ISODateTime | null;
}

export type LeadStatus = 'new' | 'contacted' | 'negotiating' | 'waiting' | 'won' | 'lost' | 'no_followup';

export interface Lead extends BaseEntity, SoftDeletable {
  name: string;
  phone: string;
  business: string;
  requestedService: string;
  estimatedValue: number | null;
  sourceChannelId: ID | null;
  campaignId: ID | null;
  initialContactDate: ISODate;
  status: LeadStatus;
  notes: string;
  convertedCustomerId: ID | null;
  convertedAt: ISODateTime | null;
  lastContactDate: ISODate | null;
}

export type InteractionChannel = 'call' | 'whatsapp' | 'message' | 'meeting' | 'email' | 'instagram' | 'other';

/** Communication history entry for a customer or lead. */
export interface Interaction extends BaseEntity, SoftDeletable {
  customerId: ID | null;
  leadId: ID | null;
  date: ISODate;
  channel: InteractionChannel;
  summary: string;
}

export type FollowUpStatus = 'pending' | 'done' | 'snoozed' | 'cancelled';

export interface FollowUp extends BaseEntity, SoftDeletable {
  customerId: ID | null;
  leadId: ID | null;
  dueDate: ISODate;
  dueTime: string | null;
  reason: string;
  notes: string;
  status: FollowUpStatus;
  completedAt: ISODateTime | null;
  result: string;
}

// ---------------------------------------------------------------- projects & tasks

export type ProjectStatus = 'idea' | 'negotiation' | 'waiting_start' | 'active' | 'waiting_customer' | 'completed' | 'cancelled';

export interface Attachment {
  id: ID;
  name: string;
  link: string;
  note: string;
}

export interface Project extends BaseEntity, SoftDeletable {
  name: string;
  customerId: ID | null;
  serviceTypeId: ID | null;
  description: string;
  startDate: ISODate | null;
  deadline: ISODate | null;
  /** Planned internal budget (expected costs). */
  budget: number | null;
  /** Price agreed with the customer. */
  contractValue: number | null;
  status: ProjectStatus;
  priority: Priority;
  /** Manual progress (0–100); used when progressMode = 'manual'. */
  progress: number;
  progressMode: 'manual' | 'tasks';
  notes: string;
  attachments: Attachment[];
  completedAt: ISODateTime | null;
  archivedAt: ISODateTime | null;
}

export type TaskStatus = 'todo' | 'in_progress' | 'done' | 'cancelled';

export interface Task extends BaseEntity, SoftDeletable {
  title: string;
  description: string;
  projectId: ID | null;
  customerId: ID | null;
  categoryId: ID | null;
  ideaId: ID | null;
  dueDate: ISODate | null;
  dueTime: string | null;
  priority: Priority;
  status: TaskStatus;
  estimateMinutes: number | null;
  notes: string;
  completedAt: ISODateTime | null;
  order: number;
}

// ---------------------------------------------------------------- reminders

export type ReminderEntityType =
  | 'generic'
  | 'task'
  | 'project'
  | 'obligation'
  | 'installment_plan'
  | 'follow_up'
  | 'customer'
  | 'lead'
  | 'growth';

export type ReminderRepeat = 'none' | 'daily' | 'weekly' | 'monthly' | 'yearly';

export interface Reminder extends BaseEntity, SoftDeletable {
  title: string;
  notes: string;
  entityType: ReminderEntityType;
  entityId: ID | null;
  /** trigger date */
  date: ISODate;
  time: string | null;
  /** When set, the reminder is relative: `date` = entity due date − offsetDays (kept in sync). */
  offsetDays: number | null;
  priority: Priority;
  repeat: ReminderRepeat;
  status: 'active' | 'done' | 'dismissed';
  snoozedUntil: ISODateTime | null;
  notifiedAt: ISODateTime | null;
  completedAt: ISODateTime | null;
}

// ---------------------------------------------------------------- growth

export interface GrowthActivity extends BaseEntity, SoftDeletable {
  title: string;
  description: string;
  categoryId: ID | null;
  frequency: Frequency;
  intervalDays: number | null;
  nextDueDate: ISODate;
  priority: Priority;
  isActive: boolean;
  notes: string;
}

export interface GrowthOccurrence extends BaseEntity {
  activityId: ID;
  dueDate: ISODate;
  status: 'done' | 'skipped' | 'missed';
  completedAt: ISODateTime | null;
  /** calendar day the occurrence was resolved */
  resolvedOn: ISODate;
  note: string;
}

export interface GrowthGoal extends BaseEntity, SoftDeletable {
  title: string;
  description: string;
  targetValue: number;
  currentValue: number;
  unit: string;
  dueDate: ISODate | null;
  status: 'active' | 'achieved' | 'dropped';
}

// ---------------------------------------------------------------- advertising

export interface AdChannel extends BaseEntity {
  name: string;
  color: string | null;
  isActive: boolean;
  notes: string;
  order: number;
}

export type CampaignStatus = 'planned' | 'active' | 'paused' | 'completed' | 'cancelled';

export interface Campaign extends BaseEntity, SoftDeletable {
  name: string;
  channelId: ID | null;
  startDate: ISODate | null;
  endDate: ISODate | null;
  budget: number | null;
  goal: string;
  notes: string;
  resultNotes: string;
  status: CampaignStatus;
}

// ---------------------------------------------------------------- ideas, AI tools, notes

export type IdeaStatus = 'idea' | 'researching' | 'planned' | 'in_progress' | 'completed' | 'rejected' | 'archived';

export interface Idea extends BaseEntity, SoftDeletable {
  title: string;
  description: string;
  categoryId: ID | null;
  priority: Priority;
  status: IdeaStatus;
  potentialCost: number | null;
  potentialRevenue: number | null;
  plannedDate: ISODate | null;
  notes: string;
  links: string[];
  projectId: ID | null;
  taskId: ID | null;
}

export type PricingType = 'free' | 'freemium' | 'paid' | 'trial' | 'unknown';

export interface AiTool extends BaseEntity, SoftDeletable {
  name: string;
  url: string;
  categoryId: ID | null;
  description: string;
  whatItDoes: string;
  pricingType: PricingType;
  priceNotes: string;
  favorite: boolean;
  rating: number | null;
  tags: string[];
  notes: string;
  isActive: boolean;
}

export interface Note extends BaseEntity, SoftDeletable {
  title: string;
  content: string;
  categoryId: ID | null;
  tags: string[];
  customerId: ID | null;
  projectId: ID | null;
  ideaId: ID | null;
  pinned: boolean;
}

// ---------------------------------------------------------------- system

export type EntityType =
  | 'account'
  | 'transaction'
  | 'category'
  | 'obligation'
  | 'installment_plan'
  | 'installment'
  | 'customer'
  | 'lead'
  | 'interaction'
  | 'follow_up'
  | 'project'
  | 'task'
  | 'reminder'
  | 'growth_activity'
  | 'growth_goal'
  | 'channel'
  | 'campaign'
  | 'idea'
  | 'ai_tool'
  | 'note';

export type ActivityAction =
  | 'created'
  | 'updated'
  | 'completed'
  | 'archived'
  | 'restored'
  | 'deleted'
  | 'payment'
  | 'status'
  | 'deadline'
  | 'contact'
  | 'converted'
  | 'note';

export interface ActivityLogEntry {
  id: ID;
  at: ISODateTime;
  entityType: EntityType;
  entityId: ID;
  action: ActivityAction;
  message: string;
  customerId: ID | null;
  projectId: ID | null;
  leadId: ID | null;
}

export interface NotificationState {
  key: string;
  readAt: ISODateTime;
}

export interface BackupRecord {
  id: ID;
  at: ISODateTime;
  kind: 'export' | 'import' | 'snapshot';
  fileName: string;
  size: number;
  recordCount: number;
  note: string;
}

export interface Snapshot {
  id: ID;
  at: ISODateTime;
  reason: string;
  data: string;
}
