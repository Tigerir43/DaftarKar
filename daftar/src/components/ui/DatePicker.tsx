import { useEffect, useMemo, useState } from 'react';
import * as Popover from '@radix-ui/react-popover';
import { CalendarDays, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { cn } from '@/lib/cn';
import { addDays, formatJalali, formatJalaliShort, isoToJalali, jalaliToISO, parseJalaliInput, todayISO, weekdayIndex, type ISODate } from '@/lib/dates';
import { faDigits } from '@/lib/digits';
import { JALALI_MONTHS, WEEKDAYS_SHORT, jalaliMonthLength } from '@/lib/jalali';
import { inputClass, useFieldProps } from './Field';

interface Props {
  value: ISODate | null;
  onChange: (v: ISODate | null) => void;
  id?: string;
  invalid?: boolean;
  placeholder?: string;
  clearable?: boolean;
  quick?: 'future' | 'past' | 'none';
  className?: string;
}

/** Jalali date field: type (۱۴۰۵/۰۷/۰۶) or pick from a Persian calendar. Stores ISO internally. */
export function DatePicker({ value, onChange, id, invalid, placeholder = 'انتخاب تاریخ', clearable = true, quick = 'future', className }: Props) {
  const f = useFieldProps(id);
  const [open, setOpen] = useState(false);
  const [text, setText] = useState(value ? formatJalaliShort(value) : '');
  const [badText, setBadText] = useState(false);

  useEffect(() => {
    setText(value ? formatJalaliShort(value) : '');
    setBadText(false);
  }, [value]);

  function commit() {
    if (!text.trim()) {
      if (value) onChange(null);
      setBadText(false);
      return;
    }
    const iso = parseJalaliInput(text);
    if (iso) {
      setBadText(false);
      if (iso !== value) onChange(iso);
      setText(formatJalaliShort(iso));
    } else setBadText(true);
  }

  const today = todayISO();
  const quicks =
    quick === 'none'
      ? []
      : quick === 'past'
        ? [
            { label: 'امروز', v: today },
            { label: 'دیروز', v: addDays(today, -1) },
          ]
        : [
            { label: 'امروز', v: today },
            { label: 'فردا', v: addDays(today, 1) },
            { label: '۳ روز بعد', v: addDays(today, 3) },
            { label: 'هفته بعد', v: addDays(today, 7) },
          ];

  return (
    <div className={className}>
      <Popover.Root open={open} onOpenChange={setOpen}>
        <div className="relative">
          <input
            id={f.id}
            aria-describedby={f['aria-describedby']}
            value={text}
            placeholder={placeholder}
            aria-invalid={invalid || f.invalid || badText || undefined}
            onChange={(e) => setText(e.target.value)}
            onBlur={commit}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                commit();
              }
              if (e.key === 'ArrowDown' && e.altKey) setOpen(true);
            }}
            className={cn(inputClass, 'num h-10 ps-10', clearable && value && 'pe-9')}
            inputMode="numeric"
            autoComplete="off"
          />
          <Popover.Trigger asChild>
            <button type="button" className="absolute top-1/2 right-2 grid size-7 -translate-y-1/2 place-items-center rounded-lg text-fg-subtle hover:bg-surface-2 hover:text-fg" aria-label="باز کردن تقویم">
              <CalendarDays className="size-4" />
            </button>
          </Popover.Trigger>
          {clearable && value && (
            <button type="button" onClick={() => onChange(null)} className="absolute top-1/2 left-2 grid size-6 -translate-y-1/2 place-items-center rounded-md text-fg-subtle hover:bg-surface-2" aria-label="پاک کردن تاریخ">
              <X className="size-3.5" />
            </button>
          )}
        </div>
        <Popover.Portal>
          <Popover.Content align="start" sideOffset={6} className="z-[70] w-[18.5rem] rounded-2xl border border-line bg-surface p-3 shadow-pop animate-pop" dir="rtl">
            <JalaliCalendar
              value={value}
              onSelect={(iso) => {
                onChange(iso);
                setOpen(false);
              }}
            />
            {quicks.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1.5 border-t border-line pt-2">
                {quicks.map((q) => (
                  <button
                    key={q.label}
                    type="button"
                    onClick={() => {
                      onChange(q.v);
                      setOpen(false);
                    }}
                    className="rounded-lg bg-surface-2 px-2 py-1 text-xs text-fg-muted hover:bg-primary-soft hover:text-primary-ink"
                  >
                    {q.label}
                  </button>
                ))}
              </div>
            )}
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>
      {badText ? (
        <p className="mt-1 text-xs text-danger">تاریخ نامعتبر است (مثال: {faDigits('1405/07/06')})</p>
      ) : value ? (
        <p className="mt-1 text-xs text-fg-subtle">{formatJalali(value, { weekday: true })}</p>
      ) : null}
    </div>
  );
}

export function JalaliCalendar({ value, onSelect }: { value: ISODate | null; onSelect: (iso: ISODate) => void }) {
  const today = todayISO();
  const initial = isoToJalali(value ?? today);
  const [view, setView] = useState({ jy: initial.jy, jm: initial.jm });
  const cells = useMemo(() => {
    const first = jalaliToISO(view.jy, view.jm, 1);
    const offset = weekdayIndex(first);
    const len = jalaliMonthLength(view.jy, view.jm);
    const out: (ISODate | null)[] = Array.from({ length: offset }, () => null);
    for (let d = 1; d <= len; d++) out.push(jalaliToISO(view.jy, view.jm, d));
    return out;
  }, [view]);
  const move = (delta: number) =>
    setView((v) => {
      const total = v.jy * 12 + (v.jm - 1) + delta;
      return { jy: Math.floor(total / 12), jm: (total % 12) + 1 };
    });
  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <button type="button" onClick={() => move(-1)} className="grid size-8 place-items-center rounded-lg hover:bg-surface-2" aria-label="ماه قبل">
          <ChevronRight className="size-4" />
        </button>
        <div className="text-sm font-semibold">
          {JALALI_MONTHS[view.jm - 1]} {faDigits(view.jy)}
        </div>
        <button type="button" onClick={() => move(1)} className="grid size-8 place-items-center rounded-lg hover:bg-surface-2" aria-label="ماه بعد">
          <ChevronLeft className="size-4" />
        </button>
      </div>
      <div className="grid grid-cols-7 gap-0.5 text-center" role="grid">
        {WEEKDAYS_SHORT.map((w) => (
          <div key={w} className="py-1 text-[0.7rem] font-medium text-fg-subtle">
            {w}
          </div>
        ))}
        {cells.map((iso, i) =>
          iso ? (
            <button
              key={iso}
              type="button"
              onClick={() => onSelect(iso)}
              aria-label={formatJalali(iso, { weekday: true })}
              aria-pressed={iso === value}
              className={cn(
                'num aspect-square rounded-lg text-sm transition-colors',
                iso === value ? 'bg-primary font-semibold text-on-primary' : iso === today ? 'bg-primary-soft font-semibold text-primary-ink' : 'hover:bg-surface-2',
                weekdayIndex(iso) === 6 && iso !== value && 'text-danger',
              )}
            >
              {faDigits(isoToJalali(iso).jd)}
            </button>
          ) : (
            <span key={`e${i}`} />
          ),
        )}
      </div>
    </div>
  );
}
