import type {
  AccountType,
  CampaignStatus,
  FollowUpStatus,
  IdeaStatus,
  InstallmentRecurrence,
  InteractionChannel,
  LeadStatus,
  PricingType,
  Priority,
  ProjectStatus,
  ReminderEntityType,
  ReminderRepeat,
  TaskStatus,
  TransactionType,
} from '@/db/types';

/** Semantic tones used consistently by badges, cards and charts across the app. */
export type Tone = 'neutral' | 'primary' | 'success' | 'warning' | 'danger' | 'info' | 'orange' | 'violet';

export interface LabelDef {
  label: string;
  tone: Tone;
}

export const PRIORITY: Record<Priority, LabelDef> = {
  low: { label: 'کم', tone: 'neutral' },
  medium: { label: 'متوسط', tone: 'info' },
  high: { label: 'زیاد', tone: 'orange' },
  urgent: { label: 'فوری', tone: 'danger' },
};
export const PRIORITY_RANK: Record<Priority, number> = { urgent: 0, high: 1, medium: 2, low: 3 };

export const TX_TYPE: Record<TransactionType, LabelDef> = {
  income: { label: 'درآمد', tone: 'success' },
  expense: { label: 'هزینه', tone: 'danger' },
  transfer: { label: 'انتقال', tone: 'info' },
};

export const ACCOUNT_TYPE: Record<AccountType, string> = {
  bank: 'حساب بانکی',
  card: 'کارت',
  cash: 'نقدی',
  crypto: 'کیف پول رمزارز',
  other: 'سایر',
};

export type ObligationStatus = 'open' | 'partial' | 'paid' | 'overdue' | 'cancelled';
export const OBLIGATION_STATUS: Record<ObligationStatus, LabelDef> = {
  open: { label: 'باز', tone: 'primary' },
  partial: { label: 'پرداخت جزئی', tone: 'info' },
  paid: { label: 'تسویه شده', tone: 'success' },
  overdue: { label: 'سررسید گذشته', tone: 'danger' },
  cancelled: { label: 'لغو شده', tone: 'neutral' },
};

export type InstallmentStatus = 'paid' | 'partial' | 'overdue' | 'due_today' | 'upcoming' | 'cancelled';
export const INSTALLMENT_STATUS: Record<InstallmentStatus, LabelDef> = {
  paid: { label: 'پرداخت شده', tone: 'success' },
  partial: { label: 'پرداخت جزئی', tone: 'info' },
  overdue: { label: 'معوق', tone: 'danger' },
  due_today: { label: 'سررسید امروز', tone: 'warning' },
  upcoming: { label: 'پرداخت نشده', tone: 'neutral' },
  cancelled: { label: 'لغو شده', tone: 'neutral' },
};

export const INSTALLMENT_RECURRENCE: Record<InstallmentRecurrence, string> = {
  monthly: 'ماهانه',
  weekly: 'هفتگی',
  biweekly: 'هر دو هفته',
  custom: 'هر چند روز (دلخواه)',
};

export const LEAD_STATUS: Record<LeadStatus, LabelDef> = {
  new: { label: 'جدید', tone: 'primary' },
  contacted: { label: 'تماس گرفته شد', tone: 'info' },
  negotiating: { label: 'در حال مذاکره', tone: 'violet' },
  waiting: { label: 'منتظر مشتری', tone: 'warning' },
  won: { label: 'موفق (مشتری شد)', tone: 'success' },
  lost: { label: 'از دست رفته', tone: 'danger' },
  no_followup: { label: 'نیاز به پیگیری ندارد', tone: 'neutral' },
};
export const OPEN_LEAD_STATUSES: LeadStatus[] = ['new', 'contacted', 'negotiating', 'waiting'];

export const FOLLOWUP_STATUS: Record<FollowUpStatus, LabelDef> = {
  pending: { label: 'در انتظار', tone: 'primary' },
  done: { label: 'انجام شد', tone: 'success' },
  snoozed: { label: 'به تعویق افتاده', tone: 'warning' },
  cancelled: { label: 'لغو شده', tone: 'neutral' },
};

export const INTERACTION_CHANNEL: Record<InteractionChannel, string> = {
  call: 'تماس تلفنی',
  whatsapp: 'واتساپ',
  message: 'پیامک / پیام',
  meeting: 'جلسه حضوری',
  email: 'ایمیل',
  instagram: 'اینستاگرام',
  other: 'سایر',
};

export const PROJECT_STATUS: Record<ProjectStatus, LabelDef> = {
  idea: { label: 'ایده', tone: 'neutral' },
  negotiation: { label: 'در حال مذاکره', tone: 'violet' },
  waiting_start: { label: 'در انتظار شروع', tone: 'info' },
  active: { label: 'فعال', tone: 'primary' },
  waiting_customer: { label: 'منتظر مشتری', tone: 'warning' },
  completed: { label: 'تکمیل شده', tone: 'success' },
  cancelled: { label: 'لغو شده', tone: 'neutral' },
};
/** Projects currently being worked on (shown in "Active projects"). */
export const IN_PROGRESS_PROJECT_STATUSES: ProjectStatus[] = ['active', 'waiting_customer', 'waiting_start'];

export const TASK_STATUS: Record<TaskStatus, LabelDef> = {
  todo: { label: 'انجام نشده', tone: 'neutral' },
  in_progress: { label: 'در حال انجام', tone: 'primary' },
  done: { label: 'انجام شده', tone: 'success' },
  cancelled: { label: 'لغو شده', tone: 'neutral' },
};

export const REMINDER_ENTITY: Record<ReminderEntityType, string> = {
  generic: 'عمومی',
  task: 'تسک',
  project: 'پروژه',
  obligation: 'مطالبه / بدهی',
  installment_plan: 'قسط',
  follow_up: 'پیگیری',
  customer: 'مشتری',
  lead: 'سرنخ',
  growth: 'فعالیت رشد',
};

export const REMINDER_REPEAT: Record<ReminderRepeat, string> = {
  none: 'بدون تکرار',
  daily: 'روزانه',
  weekly: 'هفتگی',
  monthly: 'ماهانه',
  yearly: 'سالانه',
};

export const CAMPAIGN_STATUS: Record<CampaignStatus, LabelDef> = {
  planned: { label: 'برنامه‌ریزی شده', tone: 'info' },
  active: { label: 'در حال اجرا', tone: 'primary' },
  paused: { label: 'متوقف', tone: 'warning' },
  completed: { label: 'پایان یافته', tone: 'success' },
  cancelled: { label: 'لغو شده', tone: 'neutral' },
};

export const IDEA_STATUS: Record<IdeaStatus, LabelDef> = {
  idea: { label: 'ایده', tone: 'neutral' },
  researching: { label: 'در حال بررسی', tone: 'info' },
  planned: { label: 'برنامه‌ریزی شده', tone: 'violet' },
  in_progress: { label: 'در حال اجرا', tone: 'primary' },
  completed: { label: 'انجام شده', tone: 'success' },
  rejected: { label: 'رد شده', tone: 'danger' },
  archived: { label: 'بایگانی', tone: 'neutral' },
};

export const PRICING_TYPE: Record<PricingType, LabelDef> = {
  free: { label: 'رایگان', tone: 'success' },
  freemium: { label: 'فریمیوم', tone: 'info' },
  paid: { label: 'پولی', tone: 'orange' },
  trial: { label: 'دوره آزمایشی', tone: 'violet' },
  unknown: { label: 'نامشخص', tone: 'neutral' },
};

export const GOAL_STATUS = {
  active: { label: 'در جریان', tone: 'primary' },
  achieved: { label: 'محقق شد', tone: 'success' },
  dropped: { label: 'کنار گذاشته شد', tone: 'neutral' },
} as const satisfies Record<string, LabelDef>;

export const OCCURRENCE_STATUS = {
  done: { label: 'انجام شد', tone: 'success' },
  skipped: { label: 'رد شد', tone: 'neutral' },
  missed: { label: 'از دست رفت', tone: 'danger' },
} as const satisfies Record<string, LabelDef>;

export function options<T extends string>(rec: Record<T, LabelDef | string>): { value: T; label: string }[] {
  return (Object.keys(rec) as T[]).map((value) => {
    const v = rec[value];
    return { value, label: typeof v === 'string' ? v : v.label };
  });
}
