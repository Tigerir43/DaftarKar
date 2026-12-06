import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { toast } from 'sonner';
import { Bell, Database, FlaskConical, Info, Monitor, Moon, Palette, RotateCcw, Settings as SettingsIcon, ShieldCheck, Sun, Trash2, TriangleAlert } from 'lucide-react';
import { useData, useSettings } from '@/store/data';
import { askConfirm } from '@/store/ui';
import { getAppMode } from '@/db/db';
import { ensureDefaults } from '@/db/defaults';
import { getDb } from '@/db/db';
import { cn } from '@/lib/cn';
import { faDigits, formatNumber } from '@/lib/digits';
import { logger } from '@/lib/logger';
import { updateSettings } from '@/services/settings';
import { wipeAllData } from '@/services/backup';
import { switchMode } from '@/app/mode';
import { useSystemNotifications } from '@/hooks/useSystemNotifications';
import { useAppVersion } from '@/hooks/useAppVersion';
import { resetDemo } from '@/app/boot';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Field, Input, Select, Switch } from '@/components/ui/Field';
import { PageHeader } from '@/components/ui/Page';
import { Tabs } from '@/components/ui/Tabs';
import { CategoriesSettings } from './Categories';
import { BackupSettings } from './Backup';
import { TrashSettings } from './Trash';
import type { ReminderDefaults } from '@/db/types';

const save = (patch: Parameters<typeof updateSettings>[0], msg = 'تنظیمات ذخیره شد') => updateSettings(patch).then(() => toast.success(msg));

export default function Settings() {
  const hash = typeof window !== 'undefined' ? window.location.hash.replace('#', '') : '';
  return (
    <div>
      <PageHeader title="تنظیمات" description="ترجیحات برنامه، دسته‌بندی‌ها، پشتیبان‌گیری و داده‌ها" icon={<SettingsIcon />} />
      <Tabs
        defaultValue={hash || 'general'}
        tabs={[
          { value: 'general', label: 'عمومی', content: <General /> },
          { value: 'appearance', label: 'ظاهر', content: <Appearance /> },
          { value: 'categories', label: 'دسته‌بندی‌ها', content: <CategoriesSettings /> },
          { value: 'reminders', label: 'یادآوری‌ها', content: <ReminderSettings /> },
          { value: 'backup', label: 'پشتیبان‌گیری', content: <BackupSettings /> },
          { value: 'trash', label: 'سطل بازیافت', content: <TrashSettings /> },
          { value: 'data', label: 'داده‌ها', content: <DataSettings /> },
        ]}
      />
      <AboutLinks />
    </div>
  );
}

/** Below every tab: the installed version and the way to «درباره ما» and the privacy policy. */
function AboutLinks() {
  const version = useAppVersion();
  const link = 'inline-flex min-h-11 items-center gap-1.5 rounded-xl px-3 text-sm font-medium text-fg-muted hover:bg-surface-2 hover:text-fg';
  return (
    <nav aria-label="درباره برنامه" className="mt-8 flex flex-col items-center gap-1 border-t border-line pt-4">
      <div className="flex flex-wrap justify-center gap-1">
        <Link to="/about" className={link}>
          <Info className="size-4" aria-hidden />
          درباره دفتر کار
        </Link>
        <Link to="/privacy" className={link}>
          <ShieldCheck className="size-4" aria-hidden />
          سیاست حریم خصوصی
        </Link>
      </div>
      <p className="text-center text-xs text-fg-subtle">
        دفتر کار{version && <> · نسخه <span className="num" dir="ltr">{faDigits(version)}</span></>}
      </p>
    </nav>
  );
}

function General() {
  const s = useSettings();
  const categories = useData((x) => x.categories);
  const accounts = useData((x) => x.accounts);
  const [currency, setCurrency] = useState(s.currencyLabel);
  const cats = (kind: string) => categories.filter((c) => c.kind === kind && !c.archived).map((c) => ({ value: c.id, label: c.name }));
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card>
        <CardHeader title="پول و اعداد" />
        <CardBody className="space-y-4">
          <Field label="واحد پول" hint="فقط برچسب نمایشی است؛ مبالغ ثبت‌شده تبدیل نمی‌شوند.">
            <div className="flex gap-2">
              <Select value={['تومان', 'ریال'].includes(currency) ? currency : 'other'} options={[{ value: 'تومان', label: 'تومان' }, { value: 'ریال', label: 'ریال' }, { value: 'other', label: 'دیگر…' }]} onValueChange={(v) => { if (v !== 'other') { setCurrency(v); save({ currencyLabel: v }); } else setCurrency(''); }} />
              {!['تومان', 'ریال'].includes(currency) && (
                <>
                  <Input value={currency} onChange={(e) => setCurrency(e.target.value)} placeholder="مثلاً دلار" aria-label="واحد پول دلخواه" />
                  <Button onClick={() => currency.trim() && save({ currencyLabel: currency.trim() })}>ذخیره</Button>
                </>
              )}
            </div>
          </Field>
          <Field label="نمایش ارقام">
            <Select value={s.digitStyle} options={[{ value: 'fa', label: 'فارسی (۱۲۳۴)' }, { value: 'en', label: 'انگلیسی (1234)' }]} onValueChange={(v) => save({ digitStyle: v as 'fa' | 'en' })} />
          </Field>
          <Field label="قالب تاریخ در فهرست‌ها">
            <Select value={s.dateFormat} options={[{ value: 'long', label: '۶ مهر ۱۴۰۵' }, { value: 'short', label: '۱۴۰۵/۰۷/۰۶' }]} onValueChange={(v) => save({ dateFormat: v as 'long' | 'short' })} />
          </Field>
          <p className="text-xs text-fg-subtle">تقویم نمایش: هجری شمسی (جلالی). تاریخ‌ها به‌صورت استاندارد میلادی ذخیره می‌شوند تا مرتب‌سازی و مقایسه همیشه دقیق باشد.</p>
        </CardBody>
      </Card>
      <Card>
        <CardHeader title="پیش‌فرض‌های فرم‌ها" description="برای ثبت سریع‌تر" />
        <CardBody className="space-y-4">
          <Field label="حساب پیش‌فرض">
            <Select value={s.defaultAccountId ?? ''} placeholder="اولین حساب فعال" options={accounts.filter((a) => a.isActive).map((a) => ({ value: a.id, label: a.name }))} onValueChange={(v) => save({ defaultAccountId: v || null })} />
          </Field>
          <Field label="دسته پیش‌فرض درآمد">
            <Select value={s.defaultIncomeCategoryId ?? ''} placeholder="بدون پیش‌فرض" options={cats('income')} onValueChange={(v) => save({ defaultIncomeCategoryId: v || null })} />
          </Field>
          <Field label="دسته پیش‌فرض هزینه">
            <Select value={s.defaultExpenseCategoryId ?? ''} placeholder="بدون پیش‌فرض" options={cats('expense')} onValueChange={(v) => save({ defaultExpenseCategoryId: v || null })} />
          </Field>
          <Field label="دسته هزینه تبلیغات" hint="هزینه‌های این دسته در گزارش تبلیغات حساب می‌شوند">
            <Select value={s.advertisingCategoryId ?? ''} placeholder="فقط هزینه‌های متصل به کمپین" options={cats('expense')} onValueChange={(v) => save({ advertisingCategoryId: v || null })} />
          </Field>
        </CardBody>
      </Card>
    </div>
  );
}

function Appearance() {
  const s = useSettings();
  const themes = [
    { value: 'light', label: 'روشن', icon: Sun },
    { value: 'dark', label: 'تاریک', icon: Moon },
    { value: 'system', label: 'مطابق سیستم', icon: Monitor },
  ] as const;
  return (
    <Card>
      <CardHeader title="ظاهر برنامه" icon={<Palette className="size-4" />} />
      <CardBody className="space-y-6">
        <div>
          <div className="mb-2 text-sm font-medium text-fg-muted">پوسته</div>
          <div className="grid max-w-lg grid-cols-3 gap-3" role="radiogroup" aria-label="پوسته">
            {themes.map((t) => (
              <button key={t.value} type="button" role="radio" aria-checked={s.theme === t.value} onClick={() => save({ theme: t.value })} className={cn('flex flex-col items-center gap-2 rounded-2xl border-2 p-4 text-sm font-medium', s.theme === t.value ? 'border-primary bg-primary-soft text-primary-ink' : 'border-line hover:border-line-strong')}>
                <t.icon className="size-5" />
                {t.label}
              </button>
            ))}
          </div>
        </div>
        <div className="grid max-w-lg gap-4 sm:grid-cols-2">
          <Field label="تراکم نمایش">
            <Select value={s.density} options={[{ value: 'comfortable', label: 'راحت' }, { value: 'compact', label: 'فشرده' }]} onValueChange={(v) => save({ density: v as 'comfortable' | 'compact' })} />
          </Field>
          <Field label="اندازه متن">
            <Select value={s.fontScale} options={[{ value: 'sm', label: 'کوچک' }, { value: 'md', label: 'معمولی' }, { value: 'lg', label: 'بزرگ' }]} onValueChange={(v) => save({ fontScale: v as 'sm' | 'md' | 'lg' })} />
          </Field>
        </div>
        <p className="text-xs text-fg-subtle">قلم برنامه: وزیرمتن (به‌صورت محلی بارگذاری می‌شود و به اینترنت نیاز ندارد).</p>
      </CardBody>
    </Card>
  );
}

function ReminderSettings() {
  const s = useSettings();
  const notif = useSystemNotifications();
  const [r, setR] = useState<ReminderDefaults>(s.reminders);
  useEffect(() => setR(s.reminders), [s.reminders]);
  const fields: { key: keyof ReminderDefaults; label: string; hint: string }[] = [
    { key: 'customerFollowUpDays', label: 'پیگیری پیش‌فرض مشتری (روز بعد)', hint: 'پیشنهاد تاریخ پیگیری بعدی برای مشتریان' },
    { key: 'leadFollowUpDays', label: 'پیگیری پیش‌فرض سرنخ (روز بعد)', hint: 'تاریخ پیگیری پیشنهادی هنگام ثبت سرنخ' },
    { key: 'paymentDaysBefore', label: 'هشدار پرداخت/دریافت (روز قبل)', hint: 'مطالبات و بدهی‌ها از این تعداد روز قبل در موارد فوری نمایش داده می‌شوند' },
    { key: 'installmentDaysBefore', label: 'هشدار قسط (روز قبل)', hint: 'اقساط از این تعداد روز قبل اعلان می‌شوند' },
    { key: 'projectDaysBefore', label: 'یادآوری موعد پروژه (روز قبل)', hint: 'پیش‌فرض یادآوری پروژه‌های جدید و هشدار موعد' },
    { key: 'taskDaysBefore', label: 'یادآوری تسک (روز قبل)', hint: '۰ = بدون یادآوری جداگانه (تسک‌ها در روز خودشان نمایش داده می‌شوند)' },
    { key: 'upcomingWindowDays', label: 'بازه «به‌زودی» (روز)', hint: 'یادآوری‌های داشبورد تا این تعداد روز آینده' },
  ];
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card>
        <CardHeader title="پیش‌فرض‌های یادآوری" icon={<Bell className="size-4" />} />
        <CardBody>
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              save({ reminders: r });
            }}
          >
            {fields.map((f) => (
              <Field key={f.key} label={f.label} hint={f.hint}>
                <Input type="number" min={0} max={365} value={r[f.key]} onChange={(e) => setR({ ...r, [f.key]: Math.max(0, Math.min(365, Math.round(Number(e.target.value) || 0))) })} dir="ltr" className="num w-32 text-left" />
              </Field>
            ))}
            <Button type="submit" variant="primary">
              ذخیره
            </Button>
          </form>
        </CardBody>
      </Card>
      <Card className="self-start">
        <CardHeader title="اعلان‌های سیستمی" />
        <CardBody className="space-y-3">
          <Switch
            checked={s.systemNotifications}
            onChange={async (v) => {
              // switching on asks for the permission first and only saves the setting when it is granted
              if (v) await notif.enable();
              else save({ systemNotifications: false });
            }}
            label={notif.background ? 'اعلان روی گوشی برای سررسیدها و یادآوری‌ها' : 'نمایش اعلان مرورگر برای یادآوری‌ها'}
            description={
              notif.background
                ? 'سررسید مطالبات و بدهی‌ها، اقساط، پیگیری مشتریان، موعد پروژه‌ها و تسک‌ها و یادآوری‌ها حتی وقتی برنامه بسته است اعلام می‌شوند. زمان اعلان ممکن است چند دقیقه با ساعت تعیین‌شده فاصله داشته باشد.'
                : 'وقتی برنامه (یا تب آن) باز است، یادآوری‌ها علاوه بر اعلان داخل برنامه به صورت اعلان سیستمی هم نمایش داده می‌شوند.'
            }
          />
        </CardBody>
      </Card>
    </div>
  );
}

function DataSettings() {
  const demo = getAppMode() === 'demo';
  const [usage, setUsage] = useState<{ usage: number; quota: number } | null>(null);
  const [persisted, setPersisted] = useState<boolean | null>(null);
  const [confirmText, setConfirmText] = useState('');
  useEffect(() => {
    navigator.storage?.estimate?.().then((e) => setUsage({ usage: e.usage ?? 0, quota: e.quota ?? 0 })).catch(() => undefined);
    navigator.storage?.persisted?.().then(setPersisted).catch(() => undefined);
  }, []);
  const errors = logger.entries().filter((e) => e.level === 'error');
  return (
    <div className="space-y-6">
      <Card>
        <CardHeader title="نسخه نمایشی" icon={<FlaskConical className="size-4" />} />
        <CardBody className="space-y-3">
          <p className="text-sm leading-7 text-fg-muted">
            نسخه نمایشی از یک پایگاه داده کاملاً جداگانه استفاده می‌کند و به داده‌های واقعی شما دست نمی‌زند. در حال حاضر در حالت <b>{demo ? 'نمایشی' : 'داده‌های واقعی'}</b> هستید.
          </p>
          <div className="flex flex-wrap gap-2">
            {demo ? (
              <>
                <Button variant="primary" onClick={() => switchMode('real')}>
                  بازگشت به داده‌های واقعی
                </Button>
                <Button icon={<RotateCcw className="size-4" />} onClick={() => askConfirm({ title: 'بازنشانی نسخه نمایشی', message: 'همه تغییرات در نسخه نمایشی پاک و داده‌های نمونه از نو ساخته می‌شوند.', confirmLabel: 'بازنشانی', onConfirm: () => resetDemo().then(() => toast.success('داده‌های نمایشی بازنشانی شد')) })}>
                  بازنشانی داده‌های نمایشی
                </Button>
              </>
            ) : (
              <Button variant="soft" icon={<FlaskConical className="size-4" />} onClick={() => switchMode('demo')}>
                ورود به نسخه نمایشی
              </Button>
            )}
          </div>
        </CardBody>
      </Card>
      <Card>
        <CardHeader title="ذخیره‌سازی" icon={<Database className="size-4" />} />
        <CardBody className="space-y-2 text-sm text-fg-muted">
          <p>همه داده‌ها فقط در همین مرورگر و روی همین دستگاه ذخیره می‌شوند و به هیچ سروری ارسال نمی‌شوند. برنامه بدون اینترنت هم کار می‌کند.</p>
          {usage && (
            <p className="num">
              فضای استفاده‌شده: {formatNumber(Math.round(usage.usage / 1024))} کیلوبایت {usage.quota ? `از ${formatNumber(Math.round(usage.quota / 1024 / 1024))} مگابایت در دسترس` : ''}
            </p>
          )}
          {persisted != null && <p>{persisted ? '✓ ذخیره‌سازی ماندگار فعال است (مرورگر داده‌ها را خودکار پاک نمی‌کند).' : '⚠ ذخیره‌سازی ماندگار فعال نیست؛ پشتیبان‌گیری منظم را فراموش نکنید.'}</p>}
        </CardBody>
      </Card>
      {errors.length > 0 && (
        <Card>
          <CardHeader title="گزارش خطاهای فنی" description="برای عیب‌یابی؛ شامل اطلاعات شخصی نیست" />
          <CardBody>
            <ul className="max-h-48 space-y-1 overflow-y-auto text-xs text-fg-subtle" dir="ltr">
              {errors.slice(-20).map((e, i) => (
                <li key={i}>
                  {e.at} — {e.message}
                </li>
              ))}
            </ul>
          </CardBody>
        </Card>
      )}
      <Card className="border-danger/40">
        <CardHeader title="پاک کردن همه داده‌ها" icon={<TriangleAlert className="size-4 text-danger" />} />
        <CardBody className="space-y-3">
          <p className="text-sm text-fg-muted">همه اطلاعات {demo ? 'نسخه نمایشی' : 'شما'} حذف می‌شود. پیش از آن حتماً از بخش «پشتیبان‌گیری» یک فایل پشتیبان بگیرید. (یک نسخه خودکار هم نگه داشته می‌شود.)</p>
          <Field label={`برای تأیید، عبارت «پاک شود» را بنویسید`}>
            <Input value={confirmText} onChange={(e) => setConfirmText(e.target.value)} className="max-w-xs" />
          </Field>
          <Button
            variant="danger"
            icon={<Trash2 className="size-4" />}
            disabled={confirmText.trim() !== 'پاک شود'}
            onClick={() =>
              askConfirm({
                title: 'حذف همه داده‌ها',
                message: 'آیا کاملاً مطمئن هستید؟ این کار همه حساب‌ها، تراکنش‌ها، مشتریان و پروژه‌ها را پاک می‌کند.',
                confirmLabel: 'بله، همه چیز پاک شود',
                tone: 'danger',
                onConfirm: async () => {
                  await wipeAllData();
                  await ensureDefaults(getDb());
                  setConfirmText('');
                  toast.success('همه داده‌ها پاک شد');
                },
              })
            }
          >
            پاک کردن همه داده‌ها
          </Button>
        </CardBody>
      </Card>
    </div>
  );
}

