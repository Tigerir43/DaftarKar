import { Bot, Lightbulb, Megaphone, NotebookPen, Radio, Rocket, Star, Target } from 'lucide-react';
import { Checkbox, Field, Input, Select, Switch, Textarea } from '@/components/ui/Field';
import { AmountInput } from '@/components/ui/AmountInput';
import { DatePicker } from '@/components/ui/DatePicker';
import { Combobox } from '@/components/ui/Combobox';
import { useAlive, useData } from '@/store/data';
import { todayISO } from '@/lib/dates';
import { cn } from '@/lib/cn';
import { faDigits } from '@/lib/digits';
import { FREQUENCY_LABELS, type Frequency } from '@/lib/recurrence';
import { parseTags } from '@/lib/text';
import { CAMPAIGN_STATUS, GOAL_STATUS, IDEA_STATUS, PRICING_TYPE, options } from '@/domain/labels';
import type { CampaignStatus, IdeaStatus, PricingType, Priority } from '@/db/types';
import { createGrowthActivity, createGrowthGoal, updateGrowthActivity, updateGrowthGoal } from '@/services/growth';
import { createCampaign, createChannel, updateCampaign, updateChannel } from '@/services/marketing';
import { createAiTool, createIdea, createNote, updateAiTool, updateIdea, updateNote } from '@/services/content';
import { FormModal, Grid, MoreSection, PrioritySelect, useCategoryOptions, useChannelOptions, useCustomerOptions, useFormState, useProjectOptions, useSubmit } from './kit';
import type { FormRequest } from './types';

type Props<T extends FormRequest['type']> = { req: Extract<FormRequest, { type: T }>; close: () => void };

// ============================================================ Growth

export function GrowthActivityForm({ req, close }: Props<'growth_activity'>) {
  const existing = useData((s) => (req.id ? s.growth_activities.find((a) => a.id === req.id) : undefined));
  const f = useFormState(() => ({
    title: existing?.title ?? req.initial?.title ?? '',
    description: existing?.description ?? '',
    categoryId: existing?.categoryId ?? null,
    frequency: (existing?.frequency ?? 'weekly') as Frequency,
    intervalDays: existing?.intervalDays ?? 5,
    nextDueDate: existing?.nextDueDate ?? todayISO(),
    priority: (existing?.priority ?? 'medium') as Priority,
    isActive: existing?.isActive ?? true,
    notes: existing?.notes ?? '',
  }));
  const v = f.values;
  const cats = useCategoryOptions('growth', v.categoryId);
  const { busy, error, run } = useSubmit();
  return (
    <FormModal
      title={existing ? 'ویرایش فعالیت رشد' : 'فعالیت رشد جدید'}
      description="کارهای تکراری که کسب‌وکار را رشد می‌دهند"
      icon={<Rocket className="size-5" />}
      busy={busy}
      error={error}
      onClose={close}
      onSubmit={() => {
        if (!v.title.trim()) return f.setErrors({ title: 'عنوان را وارد کنید.' });
        run(async () => {
          if (existing) await updateGrowthActivity(existing.id, v);
          else await createGrowthActivity(v);
          close();
        }, existing ? 'فعالیت ذخیره شد' : 'فعالیت رشد اضافه شد');
      }}
    >
      <Field label="عنوان" required error={f.errors.title}>
        <Input value={v.title} onChange={(e) => f.set('title')(e.target.value)} autoFocus placeholder="مثلاً انتشار پست اینستاگرام" />
      </Field>
      <Grid>
        <Field label="تکرار">
          <Select value={v.frequency} options={options(FREQUENCY_LABELS)} onValueChange={(x) => f.set('frequency')(x as Frequency)} />
        </Field>
        {v.frequency === 'custom' && (
          <Field label="هر چند روز یک‌بار">
            <Input type="number" min={1} max={365} value={v.intervalDays ?? 5} onChange={(e) => f.set('intervalDays')(Math.max(1, Number(e.target.value) || 1))} dir="ltr" className="num text-left" />
          </Field>
        )}
        <Field label="نوبت بعدی">
          <DatePicker value={v.nextDueDate} onChange={(d) => f.set('nextDueDate')(d ?? todayISO())} clearable={false} />
        </Field>
        <Field label="دسته">
          <Select value={v.categoryId ?? ''} options={cats} placeholder="بدون دسته" onValueChange={(x) => f.set('categoryId')(x || null)} />
        </Field>
        <Field label="اولویت">
          <PrioritySelect value={v.priority} onChange={f.set('priority')} />
        </Field>
      </Grid>
      <Field label="توضیحات">
        <Textarea value={v.description} onChange={(e) => f.set('description')(e.target.value)} rows={2} />
      </Field>
      <Field label="یادداشت">
        <Textarea value={v.notes} onChange={(e) => f.set('notes')(e.target.value)} rows={2} />
      </Field>
      <Switch checked={v.isActive} onChange={f.set('isActive')} label="فعال" description="فعالیت‌های غیرفعال در داشبورد و اعلان‌ها نمایش داده نمی‌شوند" />
    </FormModal>
  );
}

export function GrowthGoalForm({ req, close }: Props<'growth_goal'>) {
  const existing = useData((s) => (req.id ? s.growth_goals.find((g) => g.id === req.id) : undefined));
  const f = useFormState(() => ({
    title: existing?.title ?? '',
    description: existing?.description ?? '',
    targetValue: existing?.targetValue ?? 10,
    currentValue: existing?.currentValue ?? 0,
    unit: existing?.unit ?? '',
    dueDate: existing?.dueDate ?? null,
    status: existing?.status ?? ('active' as const),
  }));
  const v = f.values;
  const { busy, error, run } = useSubmit();
  return (
    <FormModal
      title={existing ? 'ویرایش هدف' : 'هدف رشد جدید'}
      icon={<Target className="size-5" />}
      size="sm"
      busy={busy}
      error={error}
      onClose={close}
      onSubmit={() => {
        if (!v.title.trim()) return f.setErrors({ title: 'عنوان هدف را وارد کنید.' });
        run(async () => {
          if (existing) await updateGrowthGoal(existing.id, v);
          else await createGrowthGoal(v);
          close();
        }, 'هدف ذخیره شد');
      }}
    >
      <Field label="عنوان هدف" required error={f.errors.title}>
        <Input value={v.title} onChange={(e) => f.set('title')(e.target.value)} autoFocus placeholder="مثلاً جذب ۵ مشتری جدید" />
      </Field>
      <Grid cols={3}>
        <Field label="مقدار هدف">
          <Input type="number" min={1} value={v.targetValue} onChange={(e) => f.set('targetValue')(Math.max(1, Number(e.target.value) || 1))} dir="ltr" className="num text-left" />
        </Field>
        <Field label="مقدار فعلی">
          <Input type="number" min={0} value={v.currentValue} onChange={(e) => f.set('currentValue')(Math.max(0, Number(e.target.value) || 0))} dir="ltr" className="num text-left" />
        </Field>
        <Field label="واحد">
          <Input value={v.unit} onChange={(e) => f.set('unit')(e.target.value)} placeholder="مشتری، فالوور…" />
        </Field>
      </Grid>
      <Grid>
        <Field label="موعد">
          <DatePicker value={v.dueDate} onChange={f.set('dueDate')} />
        </Field>
        <Field label="وضعیت">
          <Select value={v.status} options={options(GOAL_STATUS)} onValueChange={(x) => f.set('status')(x as typeof v.status)} />
        </Field>
      </Grid>
      <Field label="توضیحات">
        <Textarea value={v.description} onChange={(e) => f.set('description')(e.target.value)} rows={2} />
      </Field>
    </FormModal>
  );
}

// ============================================================ Advertising

export function ChannelForm({ req, close }: Props<'channel'>) {
  const existing = useData((s) => (req.id ? s.advertising_channels.find((c) => c.id === req.id) : undefined));
  const f = useFormState({ name: existing?.name ?? '', isActive: existing?.isActive ?? true, notes: existing?.notes ?? '', color: existing?.color ?? null });
  const v = f.values;
  const { busy, error, run } = useSubmit();
  return (
    <FormModal
      title={existing ? 'ویرایش کانال' : 'کانال جدید'}
      description="کانال‌ها منبع سرنخ‌ها و مشتریان هم هستند"
      icon={<Radio className="size-5" />}
      size="sm"
      busy={busy}
      error={error}
      onClose={close}
      onSubmit={() => {
        if (!v.name.trim()) return f.setErrors({ name: 'نام کانال را وارد کنید.' });
        run(async () => {
          if (existing) await updateChannel(existing.id, v);
          else {
          const created = await createChannel(v);
          req.onSaved?.(created.id);
        }
          close();
        }, 'کانال ذخیره شد');
      }}
    >
      <Field label="نام کانال" required error={f.errors.name}>
        <Input value={v.name} onChange={(e) => f.set('name')(e.target.value)} autoFocus />
      </Field>
      <Field label="یادداشت">
        <Textarea value={v.notes} onChange={(e) => f.set('notes')(e.target.value)} rows={2} />
      </Field>
      <Switch checked={v.isActive} onChange={f.set('isActive')} label="فعال" />
    </FormModal>
  );
}

export function CampaignForm({ req, close }: Props<'campaign'>) {
  const existing = useData((s) => (req.id ? s.advertising_campaigns.find((c) => c.id === req.id) : undefined));
  const f = useFormState(() => ({
    name: existing?.name ?? req.initial?.name ?? '',
    channelId: existing?.channelId ?? req.initial?.channelId ?? null,
    startDate: (existing ? existing.startDate : todayISO()) as string | null,
    endDate: existing?.endDate ?? null,
    budget: existing?.budget ?? null,
    goal: existing?.goal ?? '',
    notes: existing?.notes ?? '',
    resultNotes: existing?.resultNotes ?? '',
    status: (existing?.status ?? 'active') as CampaignStatus,
  }));
  const v = f.values;
  const channels = useChannelOptions(v.channelId);
  const { busy, error, run } = useSubmit();
  return (
    <FormModal
      title={existing ? 'ویرایش کمپین' : 'کمپین تبلیغاتی جدید'}
      icon={<Megaphone className="size-5" />}
      busy={busy}
      error={error}
      onClose={close}
      onSubmit={() => {
        if (!v.name.trim()) return f.setErrors({ name: 'نام کمپین را وارد کنید.' });
        run(async () => {
          if (existing) await updateCampaign(existing.id, v);
          else {
          const created = await createCampaign(v);
          req.onSaved?.(created.id);
        }
          close();
        }, 'کمپین ذخیره شد');
      }}
    >
      <Grid>
        <Field label="نام کمپین" required error={f.errors.name}>
          <Input value={v.name} onChange={(e) => f.set('name')(e.target.value)} autoFocus />
        </Field>
        <Field label="کانال">
          <Select value={v.channelId ?? ''} options={channels} placeholder="انتخاب کانال" onValueChange={(x) => f.set('channelId')(x || null)} />
        </Field>
        <Field label="وضعیت">
          <Select value={v.status} options={options(CAMPAIGN_STATUS)} onValueChange={(x) => f.set('status')(x as CampaignStatus)} />
        </Field>
        <Field label="بودجه" hint="هزینه واقعی از تراکنش‌های متصل به کمپین محاسبه می‌شود">
          <AmountInput value={v.budget} onChange={f.set('budget')} showWords={false} />
        </Field>
        <Field label="تاریخ شروع">
          <DatePicker value={v.startDate} onChange={f.set('startDate')} />
        </Field>
        <Field label="تاریخ پایان">
          <DatePicker value={v.endDate} onChange={f.set('endDate')} />
        </Field>
      </Grid>
      <Field label="هدف کمپین">
        <Input value={v.goal} onChange={(e) => f.set('goal')(e.target.value)} placeholder="مثلاً جذب ۱۰ سرنخ برای طراحی سایت" />
      </Field>
      <Field label="نتایج و برداشت‌ها">
        <Textarea value={v.resultNotes} onChange={(e) => f.set('resultNotes')(e.target.value)} rows={2} />
      </Field>
      <Field label="یادداشت">
        <Textarea value={v.notes} onChange={(e) => f.set('notes')(e.target.value)} rows={2} />
      </Field>
    </FormModal>
  );
}

// ============================================================ Idea

export function IdeaForm({ req, close }: Props<'idea'>) {
  const existing = useData((s) => (req.id ? s.ideas.find((i) => i.id === req.id) : undefined));
  const f = useFormState(() => ({
    title: existing?.title ?? req.initial?.title ?? '',
    description: existing?.description ?? '',
    categoryId: existing?.categoryId ?? null,
    priority: (existing?.priority ?? 'medium') as Priority,
    status: (existing?.status ?? 'idea') as IdeaStatus,
    potentialCost: existing?.potentialCost ?? null,
    potentialRevenue: existing?.potentialRevenue ?? null,
    plannedDate: existing?.plannedDate ?? null,
    notes: existing?.notes ?? '',
    linksText: (existing?.links ?? []).join('\n'),
  }));
  const v = f.values;
  const cats = useCategoryOptions('idea', v.categoryId);
  const { busy, error, run } = useSubmit();
  return (
    <FormModal
      title={existing ? 'ویرایش ایده' : 'ایده جدید'}
      description={existing ? undefined : 'فقط عنوان کافی است؛ بقیه را بعداً کامل کنید'}
      icon={<Lightbulb className="size-5" />}
      busy={busy}
      error={error}
      onClose={close}
      onSubmit={() => {
        if (!v.title.trim()) return f.setErrors({ title: 'عنوان ایده را وارد کنید.' });
        run(async () => {
          const { linksText, ...rest } = v;
          const input = { ...rest, links: linksText.split(/\s+/).filter(Boolean) };
          if (existing) await updateIdea(existing.id, input);
          else await createIdea(input);
          close();
        }, existing ? 'ایده ذخیره شد' : 'ایده ثبت شد');
      }}
    >
      <Field label="عنوان" required error={f.errors.title}>
        <Input value={v.title} onChange={(e) => f.set('title')(e.target.value)} autoFocus placeholder="ایده‌تان را بنویسید…" />
      </Field>
      <MoreSection defaultOpen={!!existing}>
        <Grid>
          <Field label="دسته">
            <Select value={v.categoryId ?? ''} options={cats} placeholder="بدون دسته" onValueChange={(x) => f.set('categoryId')(x || null)} />
          </Field>
          <Field label="اولویت">
            <PrioritySelect value={v.priority} onChange={f.set('priority')} />
          </Field>
          <Field label="وضعیت">
            <Select value={v.status} options={options(IDEA_STATUS)} onValueChange={(x) => f.set('status')(x as IdeaStatus)} />
          </Field>
          <Field label="تاریخ برنامه‌ریزی">
            <DatePicker value={v.plannedDate} onChange={f.set('plannedDate')} />
          </Field>
          <Field label="هزینه احتمالی">
            <AmountInput value={v.potentialCost} onChange={f.set('potentialCost')} showWords={false} />
          </Field>
          <Field label="درآمد احتمالی">
            <AmountInput value={v.potentialRevenue} onChange={f.set('potentialRevenue')} showWords={false} />
          </Field>
        </Grid>
        <Field label="توضیحات">
          <Textarea value={v.description} onChange={(e) => f.set('description')(e.target.value)} />
        </Field>
        <Field label="لینک‌ها" hint="هر لینک در یک خط">
          <Textarea value={v.linksText} onChange={(e) => f.set('linksText')(e.target.value)} rows={2} dir="ltr" className="text-left" />
        </Field>
        <Field label="یادداشت">
          <Textarea value={v.notes} onChange={(e) => f.set('notes')(e.target.value)} rows={2} />
        </Field>
      </MoreSection>
    </FormModal>
  );
}

// ============================================================ AI tool

export function AiToolForm({ req, close }: Props<'ai_tool'>) {
  const existing = useData((s) => (req.id ? s.ai_tools.find((t) => t.id === req.id) : undefined));
  const f = useFormState(() => ({
    name: existing?.name ?? req.initial?.name ?? '',
    url: existing?.url ?? '',
    categoryId: existing?.categoryId ?? null,
    description: existing?.description ?? '',
    whatItDoes: existing?.whatItDoes ?? '',
    pricingType: (existing?.pricingType ?? 'unknown') as PricingType,
    priceNotes: existing?.priceNotes ?? '',
    favorite: existing?.favorite ?? false,
    rating: existing?.rating ?? null,
    tagsText: (existing?.tags ?? []).join('، '),
    notes: existing?.notes ?? '',
    isActive: existing?.isActive ?? true,
  }));
  const v = f.values;
  const cats = useCategoryOptions('aiTool', v.categoryId);
  const { busy, error, run } = useSubmit();
  return (
    <FormModal
      title={existing ? 'ویرایش ابزار' : 'ابزار هوش مصنوعی جدید'}
      description={existing ? undefined : 'فقط نام و آدرس لازم است'}
      icon={<Bot className="size-5" />}
      busy={busy}
      error={error}
      onClose={close}
      onSubmit={() => {
        const errors: typeof f.errors = {};
        if (!v.name.trim()) errors.name = 'نام ابزار را وارد کنید.';
        if (!v.url.trim()) errors.url = 'آدرس وب‌سایت را وارد کنید.';
        f.setErrors(errors);
        if (Object.keys(errors).length) return;
        run(async () => {
          const { tagsText, ...rest } = v;
          const input = { ...rest, tags: parseTags(tagsText) };
          if (existing) await updateAiTool(existing.id, input);
          else await createAiTool(input);
          close();
        }, existing ? 'ابزار ذخیره شد' : 'ابزار اضافه شد');
      }}
    >
      <Grid>
        <Field label="نام" required error={f.errors.name}>
          <Input value={v.name} onChange={(e) => f.set('name')(e.target.value)} autoFocus />
        </Field>
        <Field label="آدرس وب‌سایت" required error={f.errors.url}>
          <Input value={v.url} onChange={(e) => f.set('url')(e.target.value)} dir="ltr" className="text-left" placeholder="example.com" inputMode="url" />
        </Field>
      </Grid>
      <MoreSection defaultOpen={!!existing}>
        <Grid>
          <Field label="دسته">
            <Select value={v.categoryId ?? ''} options={cats} placeholder="بدون دسته" onValueChange={(x) => f.set('categoryId')(x || null)} />
          </Field>
          <Field label="قیمت‌گذاری">
            <Select value={v.pricingType} options={options(PRICING_TYPE)} onValueChange={(x) => f.set('pricingType')(x as PricingType)} />
          </Field>
        </Grid>
        <Field label="چه کاری انجام می‌دهد؟">
          <Input value={v.whatItDoes} onChange={(e) => f.set('whatItDoes')(e.target.value)} />
        </Field>
        <Field label="توضیحات">
          <Textarea value={v.description} onChange={(e) => f.set('description')(e.target.value)} rows={2} />
        </Field>
        <Grid>
          <Field label="توضیح قیمت">
            <Input value={v.priceNotes} onChange={(e) => f.set('priceNotes')(e.target.value)} placeholder="مثلاً ۲۰ دلار در ماه" />
          </Field>
          <Field label="برچسب‌ها" hint="با ویرگول جدا کنید">
            <Input value={v.tagsText} onChange={(e) => f.set('tagsText')(e.target.value)} />
          </Field>
        </Grid>
        <Field label="امتیاز شخصی">
          <div className="flex items-center gap-1" role="radiogroup" aria-label="امتیاز">
            {[1, 2, 3, 4, 5].map((n) => (
              <button key={n} type="button" role="radio" aria-checked={v.rating === n} aria-label={`${faDigits(n)} ستاره`} onClick={() => f.set('rating')(v.rating === n ? null : n)} className="rounded p-0.5">
                <Star className={cn('size-6', v.rating && n <= v.rating ? 'fill-amber-400 text-amber-400' : 'text-fg-subtle')} />
              </button>
            ))}
          </div>
        </Field>
        <Field label="یادداشت">
          <Textarea value={v.notes} onChange={(e) => f.set('notes')(e.target.value)} rows={2} />
        </Field>
        <div className="flex flex-wrap gap-6">
          <Checkbox checked={v.favorite} onChange={f.set('favorite')} label="علاقه‌مندی" />
          <Checkbox checked={v.isActive} onChange={f.set('isActive')} label="فعال (در حال استفاده)" />
        </div>
      </MoreSection>
    </FormModal>
  );
}

// ============================================================ Note

export function NoteForm({ req, close }: Props<'note'>) {
  const existing = useData((s) => (req.id ? s.notes.find((n) => n.id === req.id) : undefined));
  const ideas = useAlive('ideas');
  const f = useFormState(() => ({
    title: existing?.title ?? req.initial?.title ?? '',
    content: existing?.content ?? req.initial?.content ?? '',
    categoryId: existing?.categoryId ?? null,
    tagsText: (existing?.tags ?? []).join('، '),
    customerId: existing?.customerId ?? req.initial?.customerId ?? null,
    projectId: existing?.projectId ?? req.initial?.projectId ?? null,
    ideaId: existing?.ideaId ?? req.initial?.ideaId ?? null,
    pinned: existing?.pinned ?? false,
  }));
  const v = f.values;
  const cats = useCategoryOptions('note', v.categoryId);
  const customers = useCustomerOptions();
  const projects = useProjectOptions(v.customerId);
  const { busy, error, run } = useSubmit();
  return (
    <FormModal
      title={existing ? 'ویرایش یادداشت' : 'یادداشت جدید'}
      icon={<NotebookPen className="size-5" />}
      size="lg"
      busy={busy}
      error={error}
      onClose={close}
      onSubmit={() => {
        if (!v.title.trim() && !v.content.trim()) return f.setErrors({ content: 'عنوان یا متن یادداشت را وارد کنید.' });
        run(async () => {
          const { tagsText, ...rest } = v;
          const input = { ...rest, tags: parseTags(tagsText) };
          if (existing) await updateNote(existing.id, input);
          else await createNote(input);
          close();
        }, 'یادداشت ذخیره شد');
      }}
    >
      <Field label="عنوان">
        <Input value={v.title} onChange={(e) => f.set('title')(e.target.value)} autoFocus />
      </Field>
      <Field label="متن" error={f.errors.content}>
        <Textarea value={v.content} onChange={(e) => f.set('content')(e.target.value)} rows={8} />
      </Field>
      <Grid>
        <Field label="دسته">
          <Select value={v.categoryId ?? ''} options={cats} placeholder="بدون دسته" onValueChange={(x) => f.set('categoryId')(x || null)} />
        </Field>
        <Field label="برچسب‌ها" hint="با ویرگول جدا کنید">
          <Input value={v.tagsText} onChange={(e) => f.set('tagsText')(e.target.value)} />
        </Field>
      </Grid>
      <MoreSection label="ارتباط با مشتری، پروژه یا ایده" defaultOpen={!!(v.customerId || v.projectId || v.ideaId)}>
        <Grid cols={3}>
          <Field label="مشتری">
            <Combobox value={v.customerId} onChange={f.set('customerId')} options={customers} placeholder="—" />
          </Field>
          <Field label="پروژه">
            <Combobox value={v.projectId} onChange={f.set('projectId')} options={projects} placeholder="—" />
          </Field>
          <Field label="ایده">
            <Combobox value={v.ideaId} onChange={f.set('ideaId')} options={ideas.map((i) => ({ value: i.id, label: i.title }))} placeholder="—" />
          </Field>
        </Grid>
      </MoreSection>
      <Checkbox checked={v.pinned} onChange={f.set('pinned')} label="سنجاق به بالای فهرست" />
    </FormModal>
  );
}
