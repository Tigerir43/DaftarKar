import { useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { toast } from 'sonner';
import { AlertCircle } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { Select, type Option } from '@/components/ui/Field';
import { useAlive, useData } from '@/store/data';
import { askConfirm, useUI } from '@/store/ui';
import { toUserMessage } from '@/lib/errors';
import type { CategoryKind, Priority } from '@/db/types';
import { PRIORITY, options } from '@/domain/labels';
import type { ComboOption } from '@/components/ui/Combobox';
import { faDigits } from '@/lib/digits';

/** Bumped by every field edit, so a form can tell whether anything changed since the user first touched it. */
let editCounter = 0;

export function useFormState<T extends object>(initial: T | (() => T)) {
  const [values, setValues] = useState<T>(initial);
  const [errors, setErrors] = useState<Partial<Record<keyof T, string>>>({});
  const set =
    <K extends keyof T>(key: K) =>
    (value: T[K]) => {
      editCounter++;
      setValues((v) => ({ ...v, [key]: value }));
      setErrors((e) => (e[key] ? { ...e, [key]: undefined } : e));
    };
  return { values, setValues, set, errors, setErrors };
}

/** Runs a save action with consistent UX: spinner, Persian error message, success toast, close. */
export function useSubmit() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // synchronous guard: state updates are async, so a double Enter / double click in the same tick
  // would otherwise save the record twice
  const inFlight = useRef(false);
  async function run(action: () => Promise<void>, success?: string) {
    if (inFlight.current) return false;
    inFlight.current = true;
    setBusy(true);
    setError(null);
    try {
      await action();
      if (success) toast.success(success);
      return true;
    } catch (e) {
      setError(toUserMessage(e));
      return false;
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }
  return { busy, error, setError, run };
}

export function FormModal({
  title,
  description,
  icon,
  onSubmit,
  busy,
  error,
  children,
  submitLabel = 'ذخیره',
  size = 'md',
  extraActions,
  onClose,
}: {
  title: ReactNode;
  description?: ReactNode;
  icon?: ReactNode;
  onSubmit: () => void;
  busy?: boolean;
  error?: string | null;
  children: ReactNode;
  submitLabel?: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  extraActions?: ReactNode;
  onClose: () => void;
}) {
  const formId = useMemo(() => `f${Math.random().toString(36).slice(2)}`, []);
  // edit count when the user first touched the form: values a form fills in by itself while opening do not count
  const baseline = useRef<number | null>(null);
  const touch = () => {
    baseline.current ??= editCounter;
  };
  function handle(e: FormEvent) {
    e.preventDefault();
    if (!busy) onSubmit();
  }
  /** Esc, a tap outside, the × button and the Android back button: never drop typed data without asking. */
  function dismiss() {
    if (busy) return;
    if (baseline.current == null || baseline.current === editCounter) return onClose();
    askConfirm({
      title: 'تغییرات ذخیره نشده',
      message: 'اطلاعاتی که در این فرم وارد کرده‌اید هنوز ذخیره نشده است. فرم بدون ذخیره بسته شود؟',
      confirmLabel: 'بستن بدون ذخیره',
      tone: 'danger',
      onConfirm: onClose,
    });
  }
  return (
    <Modal
      open
      onOpenChange={(o) => !o && dismiss()}
      title={title}
      description={description}
      icon={icon}
      size={size}
      footer={
        <>
          {extraActions && <div className="me-auto flex gap-2">{extraActions}</div>}
          <Button variant="ghost" onClick={onClose}>
            انصراف
          </Button>
          <Button variant="primary" type="submit" form={formId} loading={busy}>
            {submitLabel}
          </Button>
        </>
      }
    >
      <form
        id={formId}
        onSubmit={handle}
        onPointerDownCapture={touch}
        onKeyDownCapture={touch}
        // capture runs before the field's own handler, so the first edit (typing, paste, autofill) is counted too
        onChangeCapture={touch}
        noValidate
        onKeyDown={(e) => {
          if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) handle(e);
        }}
        className="space-y-4"
      >
        {error && <FormError message={error} />}
        {children}
      </form>
    </Modal>
  );
}

export function FormError({ message }: { message: string }) {
  return (
    <div role="alert" className="flex items-start gap-2 rounded-xl border border-danger/30 bg-danger-soft px-3 py-2.5 text-sm text-danger-ink">
      <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden />
      <span>{message}</span>
    </div>
  );
}

export function Grid({ children, cols = 2 }: { children: ReactNode; cols?: 2 | 3 }) {
  return <div className={cols === 3 ? 'grid gap-4 sm:grid-cols-3' : 'grid gap-4 sm:grid-cols-2'}>{children}</div>;
}

export function MoreSection({ children, label = 'جزئیات بیشتر (اختیاری)', defaultOpen = false }: { children: ReactNode; label?: string; defaultOpen?: boolean }) {
  return (
    <details open={defaultOpen} className="group rounded-xl border border-line bg-surface-2/40 [&_summary::-webkit-details-marker]:hidden">
      <summary className="flex cursor-pointer list-none items-center justify-between px-3.5 py-2.5 text-sm font-medium text-fg-muted select-none">
        {label}
        <span className="text-xs text-fg-subtle transition-transform group-open:rotate-180" aria-hidden>
          ▾
        </span>
      </summary>
      <div className="space-y-4 border-t border-line px-3.5 py-4">{children}</div>
    </details>
  );
}

export const closeTopForm = () => useUI.getState().closeForm();

// ---------------------------------------------------------------- option hooks

export function useCategoryOptions(kind: CategoryKind, includeId?: string | null): Option[] {
  const cats = useData((s) => s.categories);
  return useMemo(
    () =>
      cats
        .filter((c) => c.kind === kind && (!c.archived || c.id === includeId))
        .sort((a, b) => a.order - b.order)
        .map((c) => ({ value: c.id, label: c.archived ? `${c.name} (بایگانی)` : c.name })),
    [cats, kind, includeId],
  );
}

export function useAccountOptions(includeId?: string | null): Option[] {
  const accounts = useData((s) => s.accounts);
  return useMemo(
    () =>
      accounts
        .filter((a) => a.isActive || a.id === includeId)
        .sort((a, b) => a.order - b.order)
        .map((a) => ({ value: a.id, label: a.isActive ? a.name : `${a.name} (غیرفعال)` })),
    [accounts, includeId],
  );
}

export function useCustomerOptions(): ComboOption[] {
  const customers = useAlive('customers');
  return useMemo(
    () =>
      customers
        .filter((c) => !c.archivedAt)
        .sort((a, b) => a.fullName.localeCompare(b.fullName, 'fa'))
        .map((c) => ({ value: c.id, label: c.fullName, hint: [c.businessName, c.mobile && faDigits(c.mobile)].filter(Boolean).join(' • ') })),
    [customers],
  );
}

export function useLeadOptions(): ComboOption[] {
  const leads = useAlive('leads');
  return useMemo(
    () =>
      leads
        .filter((l) => !l.convertedCustomerId && !['lost', 'no_followup'].includes(l.status))
        .map((l) => ({ value: l.id, label: l.name, hint: [l.requestedService, l.phone && faDigits(l.phone)].filter(Boolean).join(' • ') })),
    [leads],
  );
}

export function useProjectOptions(customerId?: string | null): ComboOption[] {
  const projects = useAlive('projects');
  const customers = useData((s) => s.customers);
  return useMemo(() => {
    const cmap = new Map(customers.map((c) => [c.id, c.fullName]));
    return projects
      .filter((p) => !p.archivedAt)
      .sort((a, b) => {
        // the selected customer's projects first, then open ones
        const ac = customerId && a.customerId === customerId ? 0 : 1;
        const bc = customerId && b.customerId === customerId ? 0 : 1;
        if (ac !== bc) return ac - bc;
        const ao = a.status === 'completed' || a.status === 'cancelled' ? 1 : 0;
        const bo = b.status === 'completed' || b.status === 'cancelled' ? 1 : 0;
        return ao - bo || a.name.localeCompare(b.name, 'fa');
      })
      .map((p) => ({ value: p.id, label: p.name, hint: p.customerId ? cmap.get(p.customerId) : undefined }));
  }, [projects, customers, customerId]);
}

export function useCampaignOptions(): ComboOption[] {
  const campaigns = useAlive('advertising_campaigns');
  const channels = useData((s) => s.advertising_channels);
  return useMemo(() => {
    const ch = new Map(channels.map((c) => [c.id, c.name]));
    return campaigns.map((c) => ({ value: c.id, label: c.name, hint: c.channelId ? ch.get(c.channelId) : undefined }));
  }, [campaigns, channels]);
}

export function useChannelOptions(includeId?: string | null): Option[] {
  const channels = useData((s) => s.advertising_channels);
  return useMemo(
    () => channels.filter((c) => c.isActive || c.id === includeId).sort((a, b) => a.order - b.order).map((c) => ({ value: c.id, label: c.name })),
    [channels, includeId],
  );
}

export const PRIORITY_OPTIONS = options(PRIORITY);

export function PrioritySelect({ value, onChange, id }: { value: Priority; onChange: (p: Priority) => void; id?: string }) {
  return <Select id={id} value={value} options={PRIORITY_OPTIONS} onValueChange={(v) => onChange(v as Priority)} />;
}

export const REMINDER_OFFSETS: Option[] = [
  { value: '', label: 'بدون یادآوری' },
  { value: '0', label: 'روز موعد' },
  { value: '1', label: '۱ روز قبل' },
  { value: '2', label: '۲ روز قبل' },
  { value: '3', label: '۳ روز قبل' },
  { value: '5', label: '۵ روز قبل' },
  { value: '7', label: '۷ روز قبل' },
  { value: '14', label: '۱۴ روز قبل' },
];

export function ReminderOffsetSelect({ value, onChange, id, disabled }: { value: number | null; onChange: (v: number | null) => void; id?: string; disabled?: boolean }) {
  const opts = REMINDER_OFFSETS.some((o) => o.value === String(value ?? '')) ? REMINDER_OFFSETS : [...REMINDER_OFFSETS, { value: String(value), label: `${faDigits(value ?? 0)} روز قبل` }];
  return <Select id={id} disabled={disabled} value={value == null ? '' : String(value)} options={opts} onValueChange={(v) => onChange(v === '' ? null : Number(v))} />;
}
