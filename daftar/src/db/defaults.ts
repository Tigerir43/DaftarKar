import { newId } from '@/lib/id';
import type { Account, AdChannel, AppSettings, Category, CategoryKind } from './types';
import type { DaftarDB } from './db';

/** Validated categorical order (colour-blind safe on adjacent pairs); used for categories & channels. */
export const PALETTE = ['#2a78d6', '#eb6834', '#1baf7a', '#eda100', '#e87ba4', '#008300', '#4a3aa7', '#e34948'];

export const DEFAULT_CATEGORIES: Record<CategoryKind, string[]> = {
  income: ['پروژه و خدمات', 'فروش محصول', 'مشاوره', 'پشتیبانی و نگهداری', 'سایر درآمدها'],
  expense: [
    'تبلیغات',
    'اینترنت',
    'سرور',
    'هاست',
    'دامنه',
    'نرم‌افزار',
    'ابزار هوش مصنوعی',
    'تجهیزات',
    'رفت‌وآمد',
    'آموزش',
    'خدمات',
    'دستمزد',
    'سایر',
  ],
  project: ['طراحی سایت', 'سئو', 'طراحی گرافیک', 'تولید محتوا', 'پشتیبانی', 'مشاوره', 'سایر'],
  customerType: ['مشتری عادی', 'مشتری ویژه', 'شرکتی', 'همکار'],
  growth: ['شبکه‌های اجتماعی', 'آگهی و تبلیغات', 'ارتباط با مشتری', 'تولید محتوا', 'سئو', 'تحقیق و بررسی', 'فروش'],
  aiTool: [
    'متن',
    'تصویر',
    'ویدیو',
    'صدا',
    'برنامه‌نویسی',
    'سئو',
    'بازاریابی',
    'پژوهش',
    'بهره‌وری',
    'طراحی',
    'اتوماسیون',
    'سایر',
  ],
  idea: ['محصول جدید', 'خدمت جدید', 'بازاریابی', 'بهبود فرایند', 'سایر'],
  note: ['عمومی', 'جلسه', 'آموزشی', 'شخصی'],
  task: ['اجرایی', 'اداری', 'فروش', 'پیگیری', 'یادگیری'],
};

export const CATEGORY_KIND_LABELS: Record<CategoryKind, string> = {
  income: 'دسته‌های درآمد',
  expense: 'دسته‌های هزینه',
  project: 'نوع خدمت پروژه',
  customerType: 'نوع مشتری',
  growth: 'دسته‌های رشد',
  aiTool: 'دسته‌های ابزار هوش مصنوعی',
  idea: 'دسته‌های ایده',
  note: 'دسته‌های یادداشت',
  task: 'دسته‌های تسک',
};

export const DEFAULT_CHANNELS = ['دیوار', 'اینستاگرام', 'گوگل', 'معرفی', 'تلگرام', 'سایر'];

export function defaultSettings(): AppSettings {
  return {
    id: 'app',
    currencyLabel: 'تومان',
    digitStyle: 'fa',
    dateFormat: 'long',
    theme: 'system',
    density: 'comfortable',
    fontScale: 'md',
    defaultIncomeCategoryId: null,
    defaultExpenseCategoryId: null,
    defaultAccountId: null,
    advertisingCategoryId: null,
    reminders: {
      customerFollowUpDays: 3,
      leadFollowUpDays: 2,
      paymentDaysBefore: 3,
      installmentDaysBefore: 3,
      projectDaysBefore: 5,
      taskDaysBefore: 0,
      upcomingWindowDays: 7,
    },
    systemNotifications: false,
    onboardingDismissed: false,
    updatedAt: new Date().toISOString(),
  };
}

/** Creates settings, default categories, channels and starter accounts when the database is empty. Idempotent. */
export async function ensureDefaults(db: DaftarDB): Promise<void> {
  await db.transaction('rw', [db.app_settings, db.categories, db.advertising_channels, db.accounts], async () => {
    const existing = await db.app_settings.get('app');
    if (existing) return;
    const now = new Date().toISOString();
    const categories: Category[] = [];
    (Object.keys(DEFAULT_CATEGORIES) as CategoryKind[]).forEach((kind) => {
      DEFAULT_CATEGORIES[kind].forEach((name, i) => {
        categories.push({
          id: newId(),
          kind,
          name,
          color: PALETTE[i % PALETTE.length],
          order: i,
          archived: false,
          createdAt: now,
          updatedAt: now,
        });
      });
    });
    const channels: AdChannel[] = DEFAULT_CHANNELS.map((name, i) => ({
      id: newId(),
      name,
      color: PALETTE[(i + 3) % PALETTE.length],
      isActive: true,
      notes: '',
      order: i,
      createdAt: now,
      updatedAt: now,
    }));
    const accounts: Account[] = [
      { name: 'حساب بانکی اصلی', type: 'bank' as const },
      { name: 'کیف پول نقدی', type: 'cash' as const },
    ].map((a, i) => ({
      id: newId(),
      ...a,
      openingBalance: 0,
      description: '',
      isActive: true,
      order: i,
      createdAt: now,
      updatedAt: now,
    }));
    // Only add what is missing: settings can be absent while categories/channels/accounts exist
    // (e.g. after restoring a backup without settings) and names are unique.
    const existingCats = await db.categories.toArray();
    const catKeys = new Set(existingCats.map((c) => `${c.kind}|${c.name}`));
    const newCats = categories.filter((c) => !catKeys.has(`${c.kind}|${c.name}`));
    const channelNames = new Set((await db.advertising_channels.toArray()).map((c) => c.name));
    const newChannels = channels.filter((c) => !channelNames.has(c.name));
    if (newCats.length) await db.categories.bulkAdd(newCats);
    if (newChannels.length) await db.advertising_channels.bulkAdd(newChannels);
    if ((await db.accounts.count()) === 0) await db.accounts.bulkAdd(accounts);
    const allCats = [...existingCats, ...newCats];
    const firstAccount = (await db.accounts.orderBy('order').first()) ?? null;
    const settings = defaultSettings();
    settings.defaultIncomeCategoryId = allCats.find((c) => c.kind === 'income' && c.name === DEFAULT_CATEGORIES.income[0])?.id ?? allCats.find((c) => c.kind === 'income')?.id ?? null;
    settings.defaultExpenseCategoryId = null;
    settings.defaultAccountId = firstAccount?.id ?? null;
    settings.advertisingCategoryId = allCats.find((c) => c.kind === 'expense' && c.name === 'تبلیغات')?.id ?? null;
    await db.app_settings.put(settings);
  });
}
