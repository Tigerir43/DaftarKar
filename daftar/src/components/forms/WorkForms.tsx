import { BellPlus, FolderKanban, Paperclip, Plus, SquareCheckBig, Trash2 } from 'lucide-react';
import { Field, Input, Select, Textarea } from '@/components/ui/Field';
import { AmountInput } from '@/components/ui/AmountInput';
import { DatePicker } from '@/components/ui/DatePicker';
import { Combobox } from '@/components/ui/Combobox';
import { Button, IconButton } from '@/components/ui/Button';
import { Segmented } from '@/components/ui/Page';
import { useData, useSettings } from '@/store/data';
import { openForm } from '@/store/ui';
import { todayISO } from '@/lib/dates';
import { faDigits } from '@/lib/digits';
import { newId } from '@/lib/id';
import { PROJECT_STATUS, REMINDER_REPEAT, TASK_STATUS, options } from '@/domain/labels';
import type { Attachment, Priority, ProjectStatus, ReminderRepeat, TaskStatus } from '@/db/types';
import { createProject, createTask, updateProject, updateTask } from '@/services/projects';
import { createReminder, setEntityReminder, updateReminder } from '@/services/reminders';
import { FormModal, Grid, MoreSection, PrioritySelect, ReminderOffsetSelect, useCategoryOptions, useCustomerOptions, useFormState, useProjectOptions, useSubmit } from './kit';
import type { FormRequest } from './types';

type Props<T extends FormRequest['type']> = { req: Extract<FormRequest, { type: T }>; close: () => void };

function useEntityOffset(type: 'project' | 'task', id?: string) {
  return useData((s) => (id ? (s.reminders.find((r) => r.entityType === type && r.entityId === id && r.offsetDays != null && r.status === 'active' && !r.deletedAt)?.offsetDays ?? null) : undefined));
}

// ============================================================ Project

export function ProjectForm({ req, close }: Props<'project'>) {
  const settings = useSettings();
  const existing = useData((s) => (req.id ? s.projects.find((p) => p.id === req.id) : undefined));
  const offset = useEntityOffset('project', req.id);
  const f = useFormState(() => ({
    name: existing?.name ?? req.initial?.name ?? '',
    customerId: existing?.customerId ?? req.initial?.customerId ?? null,
    serviceTypeId: existing?.serviceTypeId ?? null,
    description: existing?.description ?? req.initial?.description ?? '',
    startDate: (existing ? existing.startDate : req.initial?.startDate !== undefined ? req.initial.startDate : todayISO()) as string | null,
    deadline: existing?.deadline ?? req.initial?.deadline ?? null,
    budget: existing?.budget ?? req.initial?.budget ?? null,
    contractValue: existing?.contractValue ?? req.initial?.contractValue ?? null,
    status: (existing?.status ?? req.initial?.status ?? 'active') as ProjectStatus,
    priority: (existing?.priority ?? req.initial?.priority ?? 'medium') as Priority,
    progress: existing?.progress ?? 0,
    progressMode: existing?.progressMode ?? ('tasks' as 'manual' | 'tasks'),
    notes: existing?.notes ?? req.initial?.notes ?? '',
    attachments: existing?.attachments ?? ([] as Attachment[]),
    reminder: offset === undefined ? settings.reminders.projectDaysBefore : offset,
  }));
  const v = f.values;
  const customers = useCustomerOptions();
  const services = useCategoryOptions('project', v.serviceTypeId);
  const { busy, error, run } = useSubmit();
  function submit() {
    if (!v.name.trim()) return f.setErrors({ name: 'نام پروژه را وارد کنید.' });
    run(async () => {
      const { reminder, ...input } = v;
      const id = existing ? (await updateProject(existing.id, input), existing.id) : (await createProject(input)).id;
      await setEntityReminder('project', id, `موعد تحویل: ${input.name}`, input.deadline, reminder, input.priority);
      req.onSaved?.(id);
      close();
    }, existing ? 'پروژه ذخیره شد' : 'پروژه جدید ایجاد شد');
  }
  const setAtt = (i: number, patch: Partial<Attachment>) => f.set('attachments')(v.attachments.map((a, j) => (i === j ? { ...a, ...patch } : a)));
  return (
    <FormModal title={existing ? 'ویرایش پروژه' : 'پروژه جدید'} icon={<FolderKanban className="size-5" />} onSubmit={submit} busy={busy} error={error} onClose={close} size="lg">
      <Grid>
        <Field label="نام پروژه" required error={f.errors.name} className="sm:col-span-2">
          <Input value={v.name} onChange={(e) => f.set('name')(e.target.value)} autoFocus />
        </Field>
        <Field label="مشتری">
          <Combobox
            value={v.customerId}
            onChange={f.set('customerId')}
            options={customers}
            placeholder="بدون مشتری"
            createLabel="مشتری جدید"
            onCreate={(q) => openForm({ type: 'customer', initial: { fullName: q }, onSaved: (id) => f.set('customerId')(id) })}
          />
        </Field>
        <Field label="نوع خدمت">
          <Select value={v.serviceTypeId ?? ''} options={services} placeholder="انتخاب نشده" onValueChange={(x) => f.set('serviceTypeId')(x || null)} />
        </Field>
        <Field label="وضعیت">
          <Select value={v.status} options={options(PROJECT_STATUS)} onValueChange={(x) => f.set('status')(x as ProjectStatus)} />
        </Field>
        <Field label="اولویت">
          <PrioritySelect value={v.priority} onChange={f.set('priority')} />
        </Field>
        <Field label="تاریخ شروع">
          <DatePicker value={v.startDate} onChange={f.set('startDate')} />
        </Field>
        <Field label="موعد تحویل">
          <DatePicker value={v.deadline} onChange={f.set('deadline')} />
        </Field>
        <Field label="مبلغ قرارداد" hint="مبلغی که مشتری باید بپردازد">
          <AmountInput value={v.contractValue} onChange={f.set('contractValue')} showWords={false} />
        </Field>
        <Field label="یادآوری موعد تحویل">
          <ReminderOffsetSelect value={v.reminder} onChange={f.set('reminder')} disabled={!v.deadline} />
        </Field>
      </Grid>
      <MoreSection label="پیشرفت، بودجه، توضیحات و پیوست‌ها" defaultOpen={!!existing}>
        <div>
          <div className="mb-1.5 text-[0.8125rem] font-medium text-fg-muted" aria-hidden>
            نحوه محاسبه پیشرفت
          </div>
          <Segmented
            size="sm"
            label="نحوه محاسبه پیشرفت"
            value={v.progressMode}
            onChange={f.set('progressMode')}
            options={[
              { value: 'tasks', label: 'خودکار از تسک‌ها' },
              { value: 'manual', label: 'دستی' },
            ]}
          />
        </div>
        {v.progressMode === 'manual' && (
          <Field label={`درصد پیشرفت: ${faDigits(v.progress)}٪`} htmlFor="project-progress-range">
            <input id="project-progress-range" type="range" min={0} max={100} step={5} value={v.progress} onChange={(e) => f.set('progress')(Number(e.target.value))} className="w-full accent-[var(--primary)]" />
          </Field>
        )}
        <Field label="بودجه هزینه (برنامه‌ریزی‌شده)" hint="هزینه‌های ثبت‌شده برای پروژه با این بودجه مقایسه می‌شوند">
          <AmountInput value={v.budget} onChange={f.set('budget')} showWords={false} />
        </Field>
        <Field label="توضیحات">
          <Textarea value={v.description} onChange={(e) => f.set('description')(e.target.value)} />
        </Field>
        <Field label="یادداشت">
          <Textarea value={v.notes} onChange={(e) => f.set('notes')(e.target.value)} rows={2} />
        </Field>
        <div>
          <div className="mb-2 flex items-center justify-between">
            <span className="text-[0.8125rem] font-medium text-fg-muted">پیوست‌ها (نام و لینک فایل)</span>
            <Button size="sm" variant="ghost" icon={<Plus className="size-4" />} onClick={() => f.set('attachments')([...v.attachments, { id: newId(), name: '', link: '', note: '' }])}>
              افزودن
            </Button>
          </div>
          {v.attachments.length === 0 && <p className="text-xs text-fg-subtle">لینک فایل‌های قرارداد، طراحی یا پوشه اشتراکی را اینجا نگه دارید.</p>}
          <ul className="space-y-2">
            {v.attachments.map((a, i) => (
              <li key={a.id} className="flex items-center gap-2">
                <Paperclip className="size-4 shrink-0 text-fg-subtle" aria-hidden />
                <Input value={a.name} onChange={(e) => setAtt(i, { name: e.target.value })} placeholder="نام فایل" aria-label="نام پیوست" />
                <Input value={a.link} onChange={(e) => setAtt(i, { link: e.target.value })} placeholder="https://…" dir="ltr" className="text-left" aria-label="لینک پیوست" />
                <IconButton label="حذف پیوست" size="sm" onClick={() => f.set('attachments')(v.attachments.filter((_, j) => j !== i))}>
                  <Trash2 className="size-4" />
                </IconButton>
              </li>
            ))}
          </ul>
        </div>
      </MoreSection>
    </FormModal>
  );
}

// ============================================================ Task

export function TaskForm({ req, close }: Props<'task'>) {
  const settings = useSettings();
  const existing = useData((s) => (req.id ? s.tasks.find((t) => t.id === req.id) : undefined));
  const projects = useData((s) => s.projects);
  const offset = useEntityOffset('task', req.id);
  const f = useFormState(() => ({
    title: existing?.title ?? req.initial?.title ?? '',
    description: existing?.description ?? '',
    projectId: existing?.projectId ?? req.initial?.projectId ?? null,
    customerId: existing?.customerId ?? req.initial?.customerId ?? null,
    categoryId: existing?.categoryId ?? null,
    ideaId: existing?.ideaId ?? req.initial?.ideaId ?? null,
    dueDate: existing ? existing.dueDate : req.initial?.dueDate !== undefined ? req.initial.dueDate : todayISO(),
    dueTime: existing?.dueTime ?? '',
    priority: (existing?.priority ?? req.initial?.priority ?? 'medium') as Priority,
    status: (existing?.status ?? req.initial?.status ?? 'todo') as TaskStatus,
    estimateMinutes: existing?.estimateMinutes ?? null,
    notes: existing?.notes ?? '',
    reminder: offset === undefined ? (settings.reminders.taskDaysBefore > 0 ? settings.reminders.taskDaysBefore : null) : offset,
  }));
  const v = f.values;
  const projectOptions = useProjectOptions(v.customerId);
  const customers = useCustomerOptions();
  const cats = useCategoryOptions('task', v.categoryId);
  const { busy, error, run } = useSubmit();
  function submit() {
    if (!v.title.trim()) return f.setErrors({ title: 'عنوان تسک را وارد کنید.' });
    run(async () => {
      const { reminder, ...input } = v;
      const data = { ...input, dueTime: input.dueTime || null };
      const id = existing ? (await updateTask(existing.id, data), existing.id) : (await createTask(data)).id;
      await setEntityReminder('task', id, `تسک: ${input.title}`, input.dueDate, reminder, input.priority);
      req.onSaved?.(id);
      close();
    }, existing ? 'تسک ذخیره شد' : 'تسک ثبت شد');
  }
  return (
    <FormModal title={existing ? 'ویرایش تسک' : 'تسک جدید'} icon={<SquareCheckBig className="size-5" />} onSubmit={submit} busy={busy} error={error} onClose={close}>
      <Field label="عنوان" required error={f.errors.title}>
        <Input value={v.title} onChange={(e) => f.set('title')(e.target.value)} autoFocus placeholder="چه کاری باید انجام شود؟" />
      </Field>
      <Grid>
        <Field label="تاریخ انجام">
          <DatePicker value={v.dueDate} onChange={f.set('dueDate')} />
        </Field>
        <Field label="اولویت">
          <PrioritySelect value={v.priority} onChange={f.set('priority')} />
        </Field>
        <Field label="پروژه">
          <Combobox
            value={v.projectId}
            onChange={(id) => {
              f.set('projectId')(id);
              const p = projects.find((x) => x.id === id);
              if (p?.customerId) f.set('customerId')(p.customerId);
            }}
            options={projectOptions}
            placeholder="بدون پروژه"
          />
        </Field>
        <Field label="وضعیت">
          <Select value={v.status} options={options(TASK_STATUS)} onValueChange={(x) => f.set('status')(x as TaskStatus)} />
        </Field>
      </Grid>
      <MoreSection defaultOpen={!!existing && !!(existing.description || existing.notes || existing.dueTime)}>
        <Grid>
          <Field label="ساعت">
            <Input type="time" value={v.dueTime} onChange={(e) => f.set('dueTime')(e.target.value)} dir="ltr" />
          </Field>
          <Field label="یادآوری">
            <ReminderOffsetSelect value={v.reminder} onChange={f.set('reminder')} disabled={!v.dueDate} />
          </Field>
          <Field label="مشتری">
            <Combobox value={v.customerId} onChange={f.set('customerId')} options={customers} placeholder="بدون مشتری" />
          </Field>
          <Field label="دسته">
            <Select value={v.categoryId ?? ''} options={cats} placeholder="بدون دسته" onValueChange={(x) => f.set('categoryId')(x || null)} />
          </Field>
          <Field label="زمان تخمینی (دقیقه)">
            <Input type="number" min={0} value={v.estimateMinutes ?? ''} onChange={(e) => f.set('estimateMinutes')(e.target.value === '' ? null : Math.max(0, Math.round(Number(e.target.value))))} dir="ltr" className="num text-left" />
          </Field>
        </Grid>
        <Field label="توضیحات">
          <Textarea value={v.description} onChange={(e) => f.set('description')(e.target.value)} rows={2} />
        </Field>
        <Field label="یادداشت">
          <Textarea value={v.notes} onChange={(e) => f.set('notes')(e.target.value)} rows={2} />
        </Field>
      </MoreSection>
    </FormModal>
  );
}

// ============================================================ Reminder

export function ReminderForm({ req, close }: Props<'reminder'>) {
  const existing = useData((s) => (req.id ? s.reminders.find((r) => r.id === req.id) : undefined));
  const f = useFormState(() => ({
    title: existing?.title ?? req.initial?.title ?? '',
    notes: existing?.notes ?? req.initial?.notes ?? '',
    date: existing?.date ?? req.initial?.date ?? todayISO(),
    time: existing?.time ?? req.initial?.time ?? '',
    priority: (existing?.priority ?? req.initial?.priority ?? 'medium') as Priority,
    repeat: (existing?.repeat ?? req.initial?.repeat ?? 'none') as ReminderRepeat,
  }));
  const v = f.values;
  const { busy, error, run } = useSubmit();
  function submit() {
    if (!v.title.trim()) return f.setErrors({ title: 'عنوان یادآوری را وارد کنید.' });
    run(async () => {
      const input = {
        ...v,
        time: v.time || null,
        entityType: existing?.entityType ?? req.initial?.entityType ?? 'generic',
        entityId: existing?.entityId ?? req.initial?.entityId ?? null,
        offsetDays: existing?.offsetDays ?? null,
      };
      if (existing) await updateReminder(existing.id, { ...input, offsetDays: v.date !== existing.date ? null : existing.offsetDays });
      else await createReminder(input);
      close();
    }, existing ? 'یادآوری ذخیره شد' : 'یادآوری ثبت شد');
  }
  return (
    <FormModal title={existing ? 'ویرایش یادآوری' : 'یادآوری جدید'} icon={<BellPlus className="size-5" />} onSubmit={submit} busy={busy} error={error} onClose={close} size="sm">
      <Field label="عنوان" required error={f.errors.title}>
        <Input value={v.title} onChange={(e) => f.set('title')(e.target.value)} autoFocus placeholder="چه چیزی را باید به یاد داشته باشید؟" />
      </Field>
      <Grid>
        <Field label="تاریخ" required>
          <DatePicker value={v.date} onChange={(d) => f.set('date')(d ?? todayISO())} clearable={false} />
        </Field>
        <Field label="ساعت">
          <Input type="time" value={v.time} onChange={(e) => f.set('time')(e.target.value)} dir="ltr" />
        </Field>
        <Field label="اولویت">
          <PrioritySelect value={v.priority} onChange={f.set('priority')} />
        </Field>
        <Field label="تکرار">
          <Select value={v.repeat} options={options(REMINDER_REPEAT)} onValueChange={(x) => f.set('repeat')(x as ReminderRepeat)} />
        </Field>
      </Grid>
      <Field label="توضیحات">
        <Textarea value={v.notes} onChange={(e) => f.set('notes')(e.target.value)} rows={2} />
      </Field>
    </FormModal>
  );
}
