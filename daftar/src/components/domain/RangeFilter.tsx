import { useMemo, useState } from 'react';
import { CalendarRange } from 'lucide-react';
import * as Popover from '@radix-ui/react-popover';
import { presetRange, RANGE_PRESET_LABELS, formatJalali, type DateRange, type RangePreset } from '@/lib/dates';
import { Select } from '@/components/ui/Field';
import { DatePicker } from '@/components/ui/DatePicker';
import { Button } from '@/components/ui/Button';

export interface RangeValue {
  preset: RangePreset | 'all';
  from?: string;
  to?: string;
}

export function resolveRange(v: RangeValue, today: string): DateRange | null {
  if (v.preset === 'all') return null;
  if (v.preset === 'custom') return v.from && v.to ? { from: v.from <= v.to ? v.from : v.to, to: v.from <= v.to ? v.to : v.from } : null;
  return presetRange(v.preset, today);
}

export function useRange(today: string, initial: RangeValue = { preset: 'this_month' }) {
  const [value, setValue] = useState<RangeValue>(initial);
  const range = useMemo(() => resolveRange(value, today), [value, today]);
  return { value, setValue, range };
}

export function RangeFilter({ value, onChange, allowAll = false }: { value: RangeValue; onChange: (v: RangeValue) => void; allowAll?: boolean }) {
  const opts = [
    ...(allowAll ? [{ value: 'all', label: 'همه زمان‌ها' }] : []),
    ...(['this_week', 'this_month', 'last_month', 'last_30', 'this_year', 'custom'] as const).map((p) => ({ value: p, label: RANGE_PRESET_LABELS[p] })),
  ];
  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="w-40">
        <Select aria-label="بازه زمانی" value={value.preset} options={opts} onValueChange={(p) => onChange({ ...value, preset: p as RangeValue['preset'] })} />
      </div>
      {value.preset === 'custom' && (
        <Popover.Root>
          <Popover.Trigger asChild>
            <Button icon={<CalendarRange className="size-4" />}>
              {value.from && value.to ? `${formatJalali(value.from)} تا ${formatJalali(value.to)}` : 'انتخاب بازه'}
            </Button>
          </Popover.Trigger>
          <Popover.Portal>
            <Popover.Content dir="rtl" sideOffset={6} className="z-[60] w-80 space-y-3 rounded-2xl border border-line bg-surface p-4 shadow-pop">
              <div>
                <div className="mb-1 text-xs text-fg-muted">از تاریخ</div>
                <DatePicker value={value.from ?? null} onChange={(d) => onChange({ ...value, from: d ?? undefined })} quick="past" />
              </div>
              <div>
                <div className="mb-1 text-xs text-fg-muted">تا تاریخ</div>
                <DatePicker value={value.to ?? null} onChange={(d) => onChange({ ...value, to: d ?? undefined })} quick="past" />
              </div>
            </Popover.Content>
          </Popover.Portal>
        </Popover.Root>
      )}
    </div>
  );
}
