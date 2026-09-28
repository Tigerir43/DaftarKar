import { useState } from 'react';
import { CheckCircle2, MessageSquarePlus, PhoneCall, UserPlus, UserRoundCheck, Users } from 'lucide-react';
import { Checkbox, Field, Input, Select, Textarea } from '@/components/ui/Field';
import { AmountInput } from '@/components/ui/AmountInput';
import { DatePicker } from '@/components/ui/DatePicker';
import { Combobox } from '@/components/ui/Combobox';
import { Segmented } from '@/components/ui/Page';
import { useData, useSettings } from '@/store/data';
import { openForm } from '@/store/ui';
import { addDays, todayISO } from '@/lib/dates';
import { INTERACTION_CHANNEL, LEAD_STATUS, options } from '@/domain/labels';
import type { InteractionChannel, LeadStatus } from '@/db/types';
import {
  completeFollowUp,
  convertLeadToCustomer,
  createCustomer,
  createFollowUp,
  createLead,
  logInteraction,
  updateCustomer,
  updateFollowUp,
  updateLead,
  type CustomerInput,
  type LeadInput,
} from '@/services/crm';
import { FormModal, Grid, MoreSection, useCampaignOptions, useCategoryOptions, useChannelOptions, useCustomerOptions, useFormState, useLeadOptions, useSubmit } from './kit';
import type { FormRequest } from './types';
import { UserError } from '@/lib/errors';

type Props<T extends FormRequest['type']> = { req: Extract<FormRequest, { type: T }>; close: () => void };

// ============================================================ Customer

export function CustomerForm({ req, close }: Props<'customer'>) {
  const existing = useData((s) => (req.id ? s.customers.find((c) => c.id === req.id) : undefined));
  const f = useFormState<CustomerInput & { sameWhatsapp: boolean }>(() => ({
    fullName: existing?.fullName ?? req.initial?.fullName ?? '',
    mobile: existing?.mobile ?? req.initial?.mobile ?? '',
    phone2: existing?.phone2 ?? '',
    businessName: existing?.businessName ?? req.initial?.businessName ?? '',
    city: existing?.city ?? '',
    instagram: existing?.instagram ?? '',
    whatsapp: existing?.whatsapp ?? '',
    email: existing?.email ?? '',
    typeId: existing?.typeId ?? null,
    sourceChannelId: existing?.sourceChannelId ?? req.initial?.sourceChannelId ?? null,
    campaignId: existing?.campaignId ?? null,
    notes: existing?.notes ?? '',
    lastContactDate: existing?.lastContactDate ?? null,
    nextFollowUpDate: null,
    sameWhatsapp: existing ? !!existing.whatsapp && existing.whatsapp === existing.mobile : true,
  }));
  const v = f.values;
  const types = useCategoryOptions('customerType', v.typeId);
  const channels = useChannelOptions(v.sourceChannelId);
  const campaigns = useCampaignOptions();
  const { busy, error, run } = useSubmit();
  const [dupConfirm, setDupConfirm] = useState(false);
  function submit() {
    if (!v.fullName.trim()) return f.setErrors({ fullName: 'نام مشتری را وارد کنید.' });
    const { sameWhatsapp, ...input } = v;
    if (sameWhatsapp) input.whatsapp = input.mobile;
    run(async () => {
      if (existing) {
        await updateCustomer(existing.id, input);
        req.onSaved?.(existing.id);
      } else {
        try {
          const c = await createCustomer(input, { allowDuplicate: dupConfirm });
          req.onSaved?.(c.id);
        } catch (e) {
          if (e instanceof UserError && e.message.includes('همین شماره')) setDupConfirm(true);
          throw e;
        }
      }
      close();
    }, existing ? 'اطلاعات مشتری ذخیره شد' : 'مشتری جدید ثبت شد');
  }
  return (
    <FormModal
      title={existing ? 'ویرایش مشتری' : 'مشتری جدید'}
      icon={<Users className="size-5" />}
      onSubmit={submit}
      busy={busy}
      error={error ? (dupConfirm && !existing ? `${error} برای ثبت با وجود تکراری بودن، دوباره «ذخیره» را بزنید.` : error) : null}
      onClose={close}
      size="lg"
    >
      <Grid>
        <Field label="نام و نام خانوادگی" required error={f.errors.fullName}>
          <Input value={v.fullName} onChange={(e) => f.set('fullName')(e.target.value)} autoFocus />
        </Field>
        <Field label="موبایل">
          <Input value={v.mobile} onChange={(e) => f.set('mobile')(e.target.value)} inputMode="tel" dir="ltr" className="text-left" placeholder="09xx xxx xxxx" />
        </Field>
        <Field label="نام کسب‌وکار">
          <Input value={v.businessName} onChange={(e) => f.set('businessName')(e.target.value)} />
        </Field>
        <Field label="منبع آشنایی">
          <Select value={v.sourceChannelId ?? ''} options={channels} placeholder="نامشخص" onValueChange={(x) => f.set('sourceChannelId')(x || null)} />
        </Field>
        {!existing && (
          <Field label="تاریخ پیگیری بعدی" hint="یک پیگیری در مرکز پیگیری ثبت می‌شود">
            <DatePicker value={v.nextFollowUpDate ?? null} onChange={f.set('nextFollowUpDate')} />
          </Field>
        )}
        <Field label="نوع مشتری">
          <Select value={v.typeId ?? ''} options={types} placeholder="انتخاب نشده" onValueChange={(x) => f.set('typeId')(x || null)} />
        </Field>
      </Grid>
      <MoreSection label="اطلاعات تماس و جزئیات بیشتر" defaultOpen={!!existing}>
        <Grid>
          <div className="flex flex-col gap-1.5">
            <Checkbox checked={v.sameWhatsapp} onChange={f.set('sameWhatsapp')} label="واتساپ همان شماره موبایل است" className="min-h-6" />
            {!v.sameWhatsapp && (
              <Field label="شماره واتساپ">
                <Input value={v.whatsapp} onChange={(e) => f.set('whatsapp')(e.target.value)} inputMode="tel" dir="ltr" className="text-left" />
              </Field>
            )}
          </div>
          <Field label="تلفن دوم">
            <Input value={v.phone2} onChange={(e) => f.set('phone2')(e.target.value)} inputMode="tel" dir="ltr" className="text-left" />
          </Field>
          <Field label="اینستاگرام">
            <Input value={v.instagram} onChange={(e) => f.set('instagram')(e.target.value)} dir="ltr" className="text-left" placeholder="@username" />
          </Field>
          <Field label="ایمیل">
            <Input type="email" value={v.email} onChange={(e) => f.set('email')(e.target.value)} dir="ltr" className="text-left" />
          </Field>
          <Field label="شهر">
            <Input value={v.city} onChange={(e) => f.set('city')(e.target.value)} />
          </Field>
          <Field label="کمپین جذب">
            <Combobox value={v.campaignId ?? null} onChange={f.set('campaignId')} options={campaigns} placeholder="بدون کمپین" />
          </Field>
          <Field label="تاریخ آخرین تماس">
            <DatePicker value={v.lastContactDate ?? null} onChange={f.set('lastContactDate')} quick="past" />
          </Field>
        </Grid>
        <Field label="یادداشت">
          <Textarea value={v.notes} onChange={(e) => f.set('notes')(e.target.value)} />
        </Field>
      </MoreSection>
    </FormModal>
  );
}

// ============================================================ Lead

export function LeadForm({ req, close }: Props<'lead'>) {
  const settings = useSettings();
  const existing = useData((s) => (req.id ? s.leads.find((l) => l.id === req.id) : undefined));
  const f = useFormState<LeadInput>(() => ({
    name: existing?.name ?? req.initial?.name ?? '',
    phone: existing?.phone ?? '',
    business: existing?.business ?? '',
    requestedService: existing?.requestedService ?? '',
    estimatedValue: existing?.estimatedValue ?? null,
    sourceChannelId: existing?.sourceChannelId ?? req.initial?.sourceChannelId ?? null,
    campaignId: existing?.campaignId ?? req.initial?.campaignId ?? null,
    initialContactDate: existing?.initialContactDate ?? todayISO(),
    status: existing?.status ?? 'new',
    notes: existing?.notes ?? '',
    nextFollowUpDate: existing ? null : addDays(todayISO(), settings.reminders.leadFollowUpDays),
  }));
  const v = f.values;
  const channels = useChannelOptions(v.sourceChannelId);
  const campaigns = useCampaignOptions();
  const { busy, error, run } = useSubmit();
  const noFollow = v.status === 'no_followup' || v.status === 'lost' || v.status === 'won';
  function submit() {
    if (!v.name.trim()) return f.setErrors({ name: 'نام را وارد کنید.' });
    run(async () => {
      if (existing) await updateLead(existing.id, v);
      else {
          const created = await createLead(v);
          req.onSaved?.(created.id);
        }
      close();
    }, existing ? 'سرنخ ذخیره شد' : 'سرنخ جدید ثبت شد');
  }
  return (
    <FormModal title={existing ? 'ویرایش سرنخ' : 'سرنخ جدید'} description="هر کسی که برای اولین بار با شما تماس گرفته" icon={<UserPlus className="size-5" />} onSubmit={submit} busy={busy} error={error} onClose={close} size="lg">
      <Grid>
        <Field label="نام" required error={f.errors.name}>
          <Input value={v.name} onChange={(e) => f.set('name')(e.target.value)} autoFocus />
        </Field>
        <Field label="شماره تماس">
          <Input value={v.phone} onChange={(e) => f.set('phone')(e.target.value)} inputMode="tel" dir="ltr" className="text-left" />
        </Field>
        <Field label="خدمت درخواستی">
          <Input value={v.requestedService} onChange={(e) => f.set('requestedService')(e.target.value)} placeholder="مثلاً طراحی سایت" />
        </Field>
        <Field label="منبع">
          <Select value={v.sourceChannelId ?? ''} options={channels} placeholder="نامشخص" onValueChange={(x) => f.set('sourceChannelId')(x || null)} />
        </Field>
        <Field label="وضعیت">
          <Select value={v.status ?? 'new'} options={options(LEAD_STATUS).filter((o) => existing?.convertedCustomerId || o.value !== 'won')} onValueChange={(x) => f.set('status')(x as LeadStatus)} />
        </Field>
        <Field label={existing ? 'افزودن پیگیری در تاریخ' : 'تاریخ پیگیری بعدی'} hint={noFollow ? 'برای این وضعیت پیگیری ایجاد نمی‌شود' : undefined}>
          <DatePicker value={noFollow ? null : (v.nextFollowUpDate ?? null)} onChange={f.set('nextFollowUpDate')} />
        </Field>
      </Grid>
      <MoreSection label="جزئیات بیشتر" defaultOpen={!!existing}>
        <Grid>
          <Field label="کسب‌وکار">
            <Input value={v.business} onChange={(e) => f.set('business')(e.target.value)} />
          </Field>
          <Field label="ارزش تخمینی پروژه">
            <AmountInput value={v.estimatedValue ?? null} onChange={f.set('estimatedValue')} showWords={false} />
          </Field>
          <Field label="تاریخ اولین تماس">
            <DatePicker value={v.initialContactDate ?? todayISO()} onChange={(d) => f.set('initialContactDate')(d ?? todayISO())} clearable={false} quick="past" />
          </Field>
          <Field label="کمپین">
            <Combobox value={v.campaignId ?? null} onChange={f.set('campaignId')} options={campaigns} placeholder="بدون کمپین" />
          </Field>
        </Grid>
        <Field label="یادداشت">
          <Textarea value={v.notes} onChange={(e) => f.set('notes')(e.target.value)} />
        </Field>
      </MoreSection>
    </FormModal>
  );
}

export function LeadConvertForm({ req, close }: Props<'lead_convert'>) {
  const lead = useData((s) => s.leads.find((l) => l.id === req.leadId));
  const f = useFormState({ fullName: lead?.name ?? '', mobile: lead?.phone ?? '', businessName: lead?.business ?? '', createProject: !!lead?.requestedService });
  const { busy, error, run } = useSubmit();
  if (!lead) return null;
  const v = f.values;
  return (
    <FormModal
      title="تبدیل سرنخ به مشتری"
      description="اطلاعات سرنخ، سوابق ارتباط و پیگیری‌ها به مشتری جدید منتقل می‌شوند"
      icon={<UserRoundCheck className="size-5" />}
      size="sm"
      submitLabel="تبدیل به مشتری"
      busy={busy}
      error={error}
      onClose={close}
      onSubmit={() =>
        run(async () => {
          const c = await convertLeadToCustomer(lead.id, { fullName: v.fullName, mobile: v.mobile, whatsapp: v.mobile, businessName: v.businessName });
          close();
          req.onSaved?.(c.id);
          if (v.createProject) openForm({ type: 'project', initial: { name: `${lead.requestedService || 'پروژه'} — ${c.fullName}`, customerId: c.id, contractValue: lead.estimatedValue, status: 'waiting_start' } });
        }, `«${v.fullName}» به مشتریان اضافه شد`)
      }
    >
      <Field label="نام مشتری" required>
        <Input value={v.fullName} onChange={(e) => f.set('fullName')(e.target.value)} />
      </Field>
      <Field label="موبایل">
        <Input value={v.mobile} onChange={(e) => f.set('mobile')(e.target.value)} dir="ltr" className="text-left" />
      </Field>
      <Field label="کسب‌وکار">
        <Input value={v.businessName} onChange={(e) => f.set('businessName')(e.target.value)} />
      </Field>
      <Checkbox checked={v.createProject} onChange={f.set('createProject')} label="بعد از تبدیل، پروژه جدید برای این مشتری بساز" />
    </FormModal>
  );
}

// ============================================================ Follow-ups

export function FollowUpForm({ req, close }: Props<'follow_up'>) {
  const settings = useSettings();
  const existing = useData((s) => (req.id ? s.follow_ups.find((x) => x.id === req.id) : undefined));
  const f = useFormState({
    target: (existing?.leadId && !existing.customerId) || (req.initial?.leadId && !req.initial?.customerId) ? ('lead' as const) : ('customer' as const),
    customerId: existing?.customerId ?? req.initial?.customerId ?? null,
    leadId: existing?.leadId ?? req.initial?.leadId ?? null,
    dueDate: existing?.dueDate ?? req.initial?.dueDate ?? addDays(todayISO(), settings.reminders.customerFollowUpDays),
    dueTime: existing?.dueTime ?? '',
    reason: existing?.reason ?? req.initial?.reason ?? '',
    notes: existing?.notes ?? '',
  });
  const v = f.values;
  const customerOptions = useCustomerOptions();
  const leadOptions = useLeadOptions();
  const { busy, error, run } = useSubmit();
  const fixed = !!existing || !!req.initial?.customerId || !!req.initial?.leadId;
  function submit() {
    const target = v.target === 'lead' ? { leadId: v.leadId, customerId: null } : { customerId: v.customerId, leadId: null };
    if (!target.customerId && !target.leadId) return f.setErrors({ customerId: 'مشتری یا سرنخ را انتخاب کنید.' });
    run(async () => {
      const input = { ...target, dueDate: v.dueDate, dueTime: v.dueTime || null, reason: v.reason, notes: v.notes };
      if (existing) await updateFollowUp(existing.id, input);
      else await createFollowUp(input);
      close();
    }, existing ? 'پیگیری ویرایش شد' : 'پیگیری برنامه‌ریزی شد');
  }
  return (
    <FormModal title={existing ? 'ویرایش پیگیری' : 'پیگیری جدید'} icon={<PhoneCall className="size-5" />} onSubmit={submit} busy={busy} error={error} onClose={close} size="sm">
      {!fixed && (
        <>
          <Segmented
            label="پیگیری برای"
            value={v.target}
            onChange={f.set('target')}
            options={[
              { value: 'customer', label: 'مشتری' },
              { value: 'lead', label: 'سرنخ' },
            ]}
          />
          <Field label={v.target === 'lead' ? 'سرنخ' : 'مشتری'} required error={f.errors.customerId}>
            {v.target === 'lead' ? (
              <Combobox value={v.leadId} onChange={f.set('leadId')} options={leadOptions} placeholder="انتخاب سرنخ" />
            ) : (
              <Combobox value={v.customerId} onChange={f.set('customerId')} options={customerOptions} placeholder="انتخاب مشتری" />
            )}
          </Field>
        </>
      )}
      <Grid>
        <Field label="تاریخ" required>
          <DatePicker value={v.dueDate} onChange={(d) => f.set('dueDate')(d ?? todayISO())} clearable={false} />
        </Field>
        <Field label="ساعت (اختیاری)">
          <Input type="time" value={v.dueTime} onChange={(e) => f.set('dueTime')(e.target.value)} dir="ltr" />
        </Field>
      </Grid>
      <Field label="دلیل پیگیری">
        <Input value={v.reason} onChange={(e) => f.set('reason')(e.target.value)} placeholder="مثلاً ارسال پیش‌فاکتور" autoFocus={fixed} />
      </Field>
      <Field label="یادداشت">
        <Textarea value={v.notes} onChange={(e) => f.set('notes')(e.target.value)} rows={2} />
      </Field>
    </FormModal>
  );
}

export function FollowUpCompleteForm({ req, close }: Props<'follow_up_complete'>) {
  const settings = useSettings();
  const fu = useData((s) => s.follow_ups.find((x) => x.id === req.id));
  const lead = useData((s) => (fu?.leadId ? s.leads.find((l) => l.id === fu.leadId) : undefined));
  const f = useFormState({ result: '', scheduleNext: true, nextDate: addDays(todayISO(), fu?.leadId ? settings.reminders.leadFollowUpDays : settings.reminders.customerFollowUpDays), nextReason: fu?.reason ?? '' });
  const { busy, error, run } = useSubmit();
  if (!fu) return null;
  const v = f.values;
  const canNext = !lead || !['lost', 'no_followup', 'won'].includes(lead.status) || !!fu.customerId;
  return (
    <FormModal
      title="ثبت انجام پیگیری"
      icon={<CheckCircle2 className="size-5" />}
      size="sm"
      submitLabel="ثبت"
      busy={busy}
      error={error}
      onClose={close}
      onSubmit={() =>
        run(async () => {
          await completeFollowUp(fu.id, { result: v.result, nextDate: v.scheduleNext && canNext ? v.nextDate : null, nextReason: v.nextReason });
          close();
        }, v.scheduleNext && canNext ? 'پیگیری ثبت شد و پیگیری بعدی برنامه‌ریزی شد' : 'پیگیری انجام شد')
      }
    >
      <Field label="نتیجه گفتگو">
        <Textarea value={v.result} onChange={(e) => f.set('result')(e.target.value)} rows={3} placeholder="چه صحبتی شد؟ قدم بعدی چیست؟" autoFocus />
      </Field>
      {canNext && (
        <>
          <Checkbox checked={v.scheduleNext} onChange={f.set('scheduleNext')} label="پیگیری بعدی را برنامه‌ریزی کن" />
          {v.scheduleNext && (
            <Grid>
              <Field label="تاریخ پیگیری بعدی">
                <DatePicker value={v.nextDate} onChange={(d) => f.set('nextDate')(d ?? todayISO())} clearable={false} />
              </Field>
              <Field label="دلیل">
                <Input value={v.nextReason} onChange={(e) => f.set('nextReason')(e.target.value)} />
              </Field>
            </Grid>
          )}
        </>
      )}
    </FormModal>
  );
}

export function InteractionForm({ req, close }: Props<'interaction'>) {
  const f = useFormState({ channel: 'call' as InteractionChannel, date: todayISO(), summary: '' });
  const { busy, error, run } = useSubmit();
  const v = f.values;
  return (
    <FormModal
      title="ثبت ارتباط"
      description="تماس، پیام یا جلسه با مشتری / سرنخ"
      icon={<MessageSquarePlus className="size-5" />}
      size="sm"
      busy={busy}
      error={error}
      onClose={close}
      onSubmit={() => {
        if (!v.summary.trim()) return f.setErrors({ summary: 'خلاصه ارتباط را بنویسید.' });
        run(async () => {
          await logInteraction({ customerId: req.customerId, leadId: req.leadId, ...v });
          close();
        }, 'ارتباط ثبت شد');
      }}
    >
      <Grid>
        <Field label="نوع ارتباط">
          <Select value={v.channel} options={options(INTERACTION_CHANNEL)} onValueChange={(x) => f.set('channel')(x as InteractionChannel)} />
        </Field>
        <Field label="تاریخ">
          <DatePicker value={v.date} onChange={(d) => f.set('date')(d ?? todayISO())} clearable={false} quick="past" />
        </Field>
      </Grid>
      <Field label="خلاصه" required error={f.errors.summary}>
        <Textarea value={v.summary} onChange={(e) => f.set('summary')(e.target.value)} rows={3} autoFocus />
      </Field>
    </FormModal>
  );
}

