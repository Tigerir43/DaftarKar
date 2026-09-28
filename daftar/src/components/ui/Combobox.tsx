import { useMemo, useRef, useState, type ReactNode } from 'react';
import * as Popover from '@radix-ui/react-popover';
import { Check, ChevronDown, Plus, Search, X } from 'lucide-react';
import { cn } from '@/lib/cn';
import { matchesQuery } from '@/lib/text';
import { inputClass, useFieldProps } from './Field';

export interface ComboOption {
  value: string;
  label: string;
  hint?: string;
  icon?: ReactNode;
}

interface Props {
  value: string | null;
  onChange: (v: string | null) => void;
  options: ComboOption[];
  placeholder?: string;
  id?: string;
  invalid?: boolean;
  createLabel?: string;
  onCreate?: (query: string) => void;
  emptyText?: string;
  clearable?: boolean;
}

/** Searchable select with keyboard support and an optional "create new" action. */
export function Combobox({ value, onChange, options, placeholder = 'انتخاب کنید', id, invalid, createLabel, onCreate, emptyText = 'موردی پیدا نشد', clearable = true }: Props) {
  const f = useFieldProps(id);
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const [active, setActive] = useState(0);
  const listRef = useRef<HTMLDivElement>(null);
  const selected = options.find((o) => o.value === value);
  const filtered = useMemo(() => options.filter((o) => matchesQuery(q, o.label, o.hint)).slice(0, 100), [options, q]);

  function choose(v: string | null) {
    onChange(v);
    setOpen(false);
    setQ('');
  }

  return (
    <Popover.Root
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (o) setActive(Math.max(0, filtered.findIndex((f) => f.value === value)));
      }}
    >
      <div className="relative">
        <Popover.Trigger asChild>
          <button
            id={f.id}
            type="button"
            aria-describedby={f['aria-describedby']}
            aria-invalid={invalid || f.invalid || undefined}
            aria-haspopup="listbox"
            className={cn(inputClass, 'flex h-10 items-center gap-2 text-start', clearable && selected ? 'ps-14' : 'ps-9')}
          >
            {selected?.icon}
            <span className={cn('min-w-0 flex-1 truncate', !selected && 'text-fg-subtle/80')}>{selected ? selected.label : placeholder}</span>
          </button>
        </Popover.Trigger>
        <ChevronDown className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-fg-subtle" aria-hidden />
        {clearable && selected && (
          <button type="button" onClick={() => onChange(null)} className="absolute top-1/2 left-8 grid size-5 -translate-y-1/2 place-items-center rounded text-fg-subtle hover:text-fg" aria-label="پاک کردن انتخاب">
            <X className="size-3.5" />
          </button>
        )}
      </div>
      <Popover.Portal>
        <Popover.Content align="start" sideOffset={6} className="z-[70] w-[var(--radix-popover-trigger-width)] min-w-64 rounded-xl border border-line bg-surface p-1.5 shadow-pop animate-pop" dir="rtl">
          <div className="relative mb-1">
            <Search className="pointer-events-none absolute top-1/2 right-2.5 size-4 -translate-y-1/2 text-fg-subtle" aria-hidden />
            <input
              autoFocus
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setActive(0);
              }}
              onKeyDown={(e) => {
                if (e.key === 'ArrowDown') {
                  e.preventDefault();
                  setActive((a) => Math.min(filtered.length - 1, a + 1));
                } else if (e.key === 'ArrowUp') {
                  e.preventDefault();
                  setActive((a) => Math.max(0, a - 1));
                } else if (e.key === 'Enter') {
                  e.preventDefault();
                  if (filtered[active]) choose(filtered[active].value);
                  else if (onCreate && q.trim()) {
                    onCreate(q.trim());
                    setOpen(false);
                  }
                }
              }}
              placeholder="جستجو…"
              className="h-9 w-full rounded-lg bg-surface-2 ps-8 pe-2 text-sm outline-none"
              aria-label="جستجو در گزینه‌ها"
            />
          </div>
          <div ref={listRef} role="listbox" className="max-h-64 overflow-y-auto">
            {filtered.length === 0 && <div className="px-3 py-4 text-center text-sm text-fg-subtle">{emptyText}</div>}
            {filtered.map((o, i) => (
              <button
                key={o.value}
                type="button"
                role="option"
                aria-selected={o.value === value}
                onMouseEnter={() => setActive(i)}
                onClick={() => choose(o.value)}
                className={cn('flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-start text-sm', i === active && 'bg-surface-2')}
              >
                {o.icon}
                <span className="min-w-0 flex-1">
                  <span className="block truncate">{o.label}</span>
                  {o.hint && <span className="block truncate text-xs text-fg-subtle">{o.hint}</span>}
                </span>
                {o.value === value && <Check className="size-4 text-primary" aria-hidden />}
              </button>
            ))}
          </div>
          {onCreate && (
            <button
              type="button"
              onClick={() => {
                onCreate(q.trim());
                setOpen(false);
              }}
              className="mt-1 flex w-full items-center gap-2 rounded-lg border-t border-line px-2.5 py-2 text-sm font-medium text-primary-ink hover:bg-primary-soft"
            >
              <Plus className="size-4" />
              {createLabel ?? 'ایجاد مورد جدید'}
              {q.trim() && <span className="truncate text-fg-subtle">«{q.trim()}»</span>}
            </button>
          )}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
