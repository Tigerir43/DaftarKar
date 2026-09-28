import { useMemo, useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { useData } from '@/store/data';
import { openForm } from '@/store/ui';
import { useToday } from '@/hooks/useToday';
import { cn } from '@/lib/cn';
import { faDigits } from '@/lib/digits';
import { addDays, formatJalali, isoToJalali, jalaliMonthRange, jalaliToISO, weekRangeOf, weekdayIndex, eachDay, relativeDay } from '@/lib/dates';
import { JALALI_MONTHS, WEEKDAYS, WEEKDAYS_SHORT } from '@/lib/jalali';
import { calendarEvents, CALENDAR_KIND, type CalendarEvent, type CalendarKind } from '@/domain/calendar';
import { openEntity } from '@/app/navigate';
import { Card } from '@/components/ui/Card';
import { Button, IconButton } from '@/components/ui/Button';
import { PageHeader, Segmented } from '@/components/ui/Page';
import { TONE_CLASSES, TONE_DOT } from '@/components/ui/Badge';
import { EmptyState } from '@/components/ui/States';

type View = 'month' | 'week' | 'day';

export default function Calendar() {
  const today = useToday();
  const data = useData(
    useShallow((s) => ({
      tasks: s.tasks,
      projects: s.projects,
      follow_ups: s.follow_ups,
      customers: s.customers,
      leads: s.leads,
      installment_plans: s.installment_plans,
      installments: s.installments,
      transactions: s.transactions,
      obligations: s.obligations,
      growth_activities: s.growth_activities,
      growth_occurrences: s.growth_occurrences,
      reminders: s.reminders,
    })),
  );
  const [view, setView] = useState<View>('month');
  const [cursor, setCursor] = useState(today);
  const [hidden, setHidden] = useState<Set<CalendarKind>>(new Set());
  const j = isoToJalali(cursor);
  const range = useMemo(() => {
    if (view === 'day') return { from: cursor, to: cursor };
    if (view === 'week') return weekRangeOf(cursor);
    const m = jalaliMonthRange(j.jy, j.jm);
    return { from: weekRangeOf(m.from).from, to: weekRangeOf(m.to).to };
  }, [view, cursor, j.jy, j.jm]);
  const events = useMemo(() => calendarEvents(data, range, today).filter((e) => !hidden.has(e.kind)), [data, range, today, hidden]);
  const byDay = useMemo(() => {
    const m = new Map<string, CalendarEvent[]>();
    for (const e of events) m.set(e.date, [...(m.get(e.date) ?? []), e]);
    return m;
  }, [events]);

  function move(delta: number) {
    if (view === 'day') setCursor(addDays(cursor, delta));
    else if (view === 'week') setCursor(addDays(cursor, delta * 7));
    else {
      const total = j.jy * 12 + (j.jm - 1) + delta;
      setCursor(jalaliToISO(Math.floor(total / 12), (total % 12) + 1, 1));
    }
  }
  const title = view === 'month' ? `${JALALI_MONTHS[j.jm - 1]} ${faDigits(j.jy)}` : view === 'week' ? `${formatJalali(range.from, { year: false })} تا ${formatJalali(range.to)}` : formatJalali(cursor, { weekday: true });

  return (
    <div>
      <PageHeader
        title="تقویم"
        description="تسک‌ها، موعد پروژه‌ها، پیگیری‌ها، اقساط، پرداخت‌ها، فعالیت‌های رشد و یادآوری‌ها"
        icon={<CalendarDays />}
        actions={
          <Button variant="primary" icon={<Plus className="size-4" />} onClick={() => openForm({ type: 'task', initial: { dueDate: cursor } })}>
            تسک در این تاریخ
          </Button>
        }
      />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-1">
          <IconButton label={view === 'month' ? 'ماه قبل' : view === 'week' ? 'هفته قبل' : 'روز قبل'} variant="secondary" onClick={() => move(-1)}>
            <ChevronRight className="size-4" />
          </IconButton>
          <IconButton label={view === 'month' ? 'ماه بعد' : view === 'week' ? 'هفته بعد' : 'روز بعد'} variant="secondary" onClick={() => move(1)}>
            <ChevronLeft className="size-4" />
          </IconButton>
          <Button size="sm" variant="ghost" onClick={() => setCursor(today)}>
            امروز
          </Button>
        </div>
        <h2 className="num text-lg font-bold">{title}</h2>
        <div className="ms-auto">
          <Segmented
            label="نمای تقویم"
            value={view}
            onChange={setView}
            options={[
              { value: 'month', label: 'ماه' },
              { value: 'week', label: 'هفته' },
              { value: 'day', label: 'روز' },
            ]}
          />
        </div>
      </div>
      <div className="mb-4 flex flex-wrap gap-1.5" role="group" aria-label="فیلتر نوع رویدادها">
        {(Object.keys(CALENDAR_KIND) as CalendarKind[]).map((k) => {
          const on = !hidden.has(k);
          return (
            <button
              key={k}
              type="button"
              aria-pressed={on}
              onClick={() => setHidden((h) => {
                const n = new Set(h);
                if (n.has(k)) n.delete(k);
                else n.add(k);
                return n;
              })}
              className={cn('inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors', on ? 'border-line bg-surface' : 'border-transparent bg-surface-2 text-fg-subtle line-through')}
            >
              <span className={cn('size-2 rounded-full', TONE_DOT[CALENDAR_KIND[k].tone])} aria-hidden />
              {CALENDAR_KIND[k].label}
            </button>
          );
        })}
      </div>

      {view === 'month' && (
        <Card className="overflow-hidden">
          <div className="grid grid-cols-7 border-b border-line bg-surface-2/60 text-center text-xs font-medium text-fg-subtle">
            {WEEKDAYS.map((w, i) => (
              <div key={w} className="py-2">
                <span className="hidden sm:inline">{w}</span>
                <span className="sm:hidden">{WEEKDAYS_SHORT[i]}</span>
              </div>
            ))}
          </div>
          <div className="grid grid-cols-7">
            {eachDay(range).map((day) => {
              const inMonth = isoToJalali(day).jm === j.jm;
              const list = byDay.get(day) ?? [];
              return (
                <div key={day} className={cn('min-h-20 border-b border-l border-line p-1 sm:min-h-28 sm:p-1.5', !inMonth && 'bg-surface-2/40', weekdayIndex(day) === 0 && 'border-l-line')}>
                  <button
                    type="button"
                    onClick={() => {
                      setCursor(day);
                      setView('day');
                    }}
                    className={cn('num mb-1 grid size-7 place-items-center rounded-full text-xs font-medium', day === today ? 'bg-primary text-on-primary' : inMonth ? 'text-fg hover:bg-surface-2' : 'text-fg-subtle', weekdayIndex(day) === 6 && day !== today && 'text-danger-ink')}
                    aria-label={`${formatJalali(day, { weekday: true })}، ${faDigits(list.length)} رویداد`}
                  >
                    {faDigits(isoToJalali(day).jd)}
                  </button>
                  <div className="hidden space-y-0.5 sm:block">
                    {list.slice(0, 3).map((e) => (
                      <EventChip key={e.key} e={e} />
                    ))}
                    {list.length > 3 && (
                      <button type="button" onClick={() => { setCursor(day); setView('day'); }} className="w-full px-1 text-start text-[0.7rem] text-fg-subtle hover:text-fg">
                        +{faDigits(list.length - 3)} مورد دیگر
                      </button>
                    )}
                  </div>
                  {list.length > 0 && (
                    <div className="flex flex-wrap gap-0.5 sm:hidden" aria-hidden>
                      {list.slice(0, 4).map((e) => (
                        <span key={e.key} className={cn('size-1.5 rounded-full', TONE_DOT[CALENDAR_KIND[e.kind].tone])} />
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </Card>
      )}

      {view === 'week' && (
        <div className="grid gap-3 md:grid-cols-7">
          {eachDay(range).map((day) => {
            const list = byDay.get(day) ?? [];
            return (
              <Card key={day} className={cn('min-h-40 p-2', day === today && 'border-primary/50')}>
                <button type="button" onClick={() => { setCursor(day); setView('day'); }} className="mb-2 w-full text-start">
                  <div className="text-xs text-fg-subtle">{WEEKDAYS[weekdayIndex(day)]}</div>
                  <div className={cn('num text-sm font-bold', day === today && 'text-primary-ink')}>{formatJalali(day, { year: false })}</div>
                </button>
                <div className="space-y-1">
                  {list.map((e) => (
                    <EventChip key={e.key} e={e} />
                  ))}
                  {!list.length && <p className="py-3 text-center text-xs text-fg-subtle">—</p>}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {view === 'day' && (
        <Card>
          <div className="border-b border-line px-5 py-3 text-sm text-fg-subtle">{relativeDay(cursor, today)}</div>
          {events.length === 0 ? (
            <EmptyState icon={<CalendarDays className="size-7" />} title="برای این روز رویدادی ثبت نشده" action={<Button variant="soft" icon={<Plus className="size-4" />} onClick={() => openForm({ type: 'task', initial: { dueDate: cursor } })}>تسک برای این روز</Button>} />
          ) : (
            <ul className="divide-y divide-line">
              {events.map((e) => (
                <li key={e.key}>
                  <button type="button" onClick={() => openEntity(e.target.type, e.target.id)} className="flex w-full items-center gap-3 px-5 py-3 text-start hover:bg-surface-2/60">
                    <span className="num w-12 shrink-0 text-sm text-fg-subtle">{e.time ? faDigits(e.time) : 'تمام روز'}</span>
                    <span className={cn('rounded-full px-2 py-0.5 text-xs font-medium', TONE_CLASSES[CALENDAR_KIND[e.kind].tone])}>{CALENDAR_KIND[e.kind].label}</span>
                    <span className={cn('flex-1 text-sm', e.done && 'text-fg-subtle line-through')}>{e.title}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}
    </div>
  );
}

function EventChip({ e }: { e: CalendarEvent }) {
  return (
    <button
      type="button"
      onClick={() => openEntity(e.target.type, e.target.id)}
      title={`${CALENDAR_KIND[e.kind].label}: ${e.title}`}
      className={cn('block w-full truncate rounded-md px-1.5 py-0.5 text-start text-[0.7rem] font-medium', TONE_CLASSES[CALENDAR_KIND[e.kind].tone], e.done && 'opacity-50 line-through')}
    >
      {e.time && <span className="num">{faDigits(e.time)} </span>}
      {e.title}
    </button>
  );
}
