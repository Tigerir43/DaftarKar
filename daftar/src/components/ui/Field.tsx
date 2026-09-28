import { createContext, forwardRef, useContext, useId, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import { ChevronDown } from 'lucide-react';
import { cn } from '@/lib/cn';

export const inputClass =
  'w-full rounded-xl border border-line bg-surface px-3.5 text-sm text-fg placeholder:text-fg-subtle/70 transition-colors hover:border-line-strong focus:border-primary focus:ring-4 focus:ring-primary/15 focus:outline-none disabled:opacity-60 aria-[invalid=true]:border-danger aria-[invalid=true]:focus:ring-danger/15';

/** Field provides an id so its label is always programmatically associated with the control inside it. */
const FieldCtx = createContext<{ id: string; describedBy?: string; invalid?: boolean } | null>(null);

export function useFieldProps(id?: string) {
  const ctx = useContext(FieldCtx);
  return { id: id ?? ctx?.id, 'aria-describedby': ctx?.describedBy, invalid: ctx?.invalid };
}

export function Field({
  label,
  error,
  hint,
  required,
  children,
  className,
  htmlFor,
}: {
  label?: ReactNode;
  error?: string | null;
  hint?: ReactNode;
  required?: boolean;
  children: ReactNode;
  className?: string;
  htmlFor?: string;
}) {
  const auto = useId();
  const id = htmlFor ?? auto;
  const msgId = `${id}-msg`;
  return (
    <FieldCtx.Provider value={{ id, describedBy: error || hint ? msgId : undefined, invalid: !!error }}>
    <div className={cn('flex flex-col gap-1.5', className)}>
      {label && (
        <label htmlFor={id} className="text-[0.8125rem] font-medium text-fg-muted">
          {label}
          {required && <span className="ms-0.5 text-danger" aria-hidden>*</span>}
        </label>
      )}
      {children}
      {error ? (
        <p id={msgId} role="alert" className="text-xs font-medium text-danger">
          {error}
        </p>
      ) : hint ? (
        <p id={msgId} className="text-xs text-fg-subtle">
          {hint}
        </p>
      ) : null}
    </div>
    </FieldCtx.Provider>
  );
}

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement> & { invalid?: boolean }>(function Input(
  { className, invalid, id, ...rest },
  ref,
) {
  const f = useFieldProps(id);
  return <input ref={ref} id={f.id} aria-describedby={f['aria-describedby']} aria-invalid={invalid || f.invalid || undefined} className={cn(inputClass, 'h-10', className)} {...rest} />;
});

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement> & { invalid?: boolean }>(function Textarea(
  { className, invalid, rows = 3, id, ...rest },
  ref,
) {
  const f = useFieldProps(id);
  return <textarea ref={ref} id={f.id} aria-describedby={f['aria-describedby']} rows={rows} aria-invalid={invalid || f.invalid || undefined} className={cn(inputClass, 'min-h-20 py-2.5 leading-relaxed', className)} {...rest} />;
});

export interface Option {
  value: string;
  label: string;
  disabled?: boolean;
}

export const Select = forwardRef<
  HTMLSelectElement,
  Omit<SelectHTMLAttributes<HTMLSelectElement>, 'onChange'> & { options: Option[]; placeholder?: string; invalid?: boolean; onValueChange?: (v: string) => void; onChange?: SelectHTMLAttributes<HTMLSelectElement>['onChange'] }
>(function Select({ className, options, placeholder, invalid, onValueChange, onChange, id, ...rest }, ref) {
  const f = useFieldProps(id);
  return (
    <div className="relative">
      <select
        ref={ref}
        id={f.id}
        aria-describedby={f['aria-describedby']}
        aria-invalid={invalid || f.invalid || undefined}
        className={cn(inputClass, 'h-10 cursor-pointer appearance-none pe-3.5 ps-9', className)}
        onChange={(e) => {
          onChange?.(e);
          onValueChange?.(e.target.value);
        }}
        {...rest}
      >
        {placeholder != null && <option value="">{placeholder}</option>}
        {options.map((o) => (
          <option key={o.value} value={o.value} disabled={o.disabled}>
            {o.label}
          </option>
        ))}
      </select>
      <ChevronDown className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-fg-subtle" aria-hidden />
    </div>
  );
});

export function Switch({ checked, onChange, label, description, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: ReactNode; description?: ReactNode; disabled?: boolean }) {
  const id = useId();
  return (
    <div className="flex items-center justify-between gap-4">
      <label htmlFor={id} className="min-w-0 cursor-pointer">
        <span className="block text-sm font-medium">{label}</span>
        {description && <span className="mt-0.5 block text-xs text-fg-subtle">{description}</span>}
      </label>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cn(
          'relative h-6 w-11 shrink-0 rounded-full transition-colors disabled:opacity-50',
          checked ? 'bg-primary' : 'bg-surface-3',
        )}
      >
        <span
          className={cn(
            'absolute top-0.5 size-5 rounded-full bg-white shadow transition-all',
            checked ? 'left-0.5' : 'left-[calc(100%-1.375rem)]',
          )}
        />
      </button>
    </div>
  );
}

export function Checkbox({ checked, onChange, label, className }: { checked: boolean; onChange: (v: boolean) => void; label: ReactNode; className?: string }) {
  return (
    <label className={cn('inline-flex cursor-pointer items-center gap-2 text-sm', className)}>
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="size-4 rounded accent-[var(--primary)]" />
      {label}
    </label>
  );
}
