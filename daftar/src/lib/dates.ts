/**
 * Date utilities.
 * Internal storage: calendar dates as ISO `YYYY-MM-DD` strings (Gregorian, local),
 * timestamps as full ISO strings. ISO strings sort lexicographically, which keeps
 * sorting & comparisons reliable regardless of the Jalali display format.
 */
import { faDigits } from './digits';
import { JALALI_MONTHS, WEEKDAYS, isValidJalaliDate, jalaliMonthLength, toGregorian, toJalali, type JalaliDate } from './jalali';

export type ISODate = string;

const pad = (n: number) => String(n).padStart(2, '0');
const ISO_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

export function isISODate(value: unknown): value is ISODate {
  if (typeof value !== 'string') return false;
  const m = ISO_RE.exec(value);
  if (!m) return false;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  const dt = new Date(Date.UTC(y, mo - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d;
}

export function parseISO(iso: ISODate): { y: number; m: number; d: number } {
  const m = ISO_RE.exec(iso);
  if (!m) throw new RangeError(`تاریخ نامعتبر: ${iso}`);
  return { y: Number(m[1]), m: Number(m[2]), d: Number(m[3]) };
}

export function makeISO(y: number, m: number, d: number): ISODate {
  return `${String(y).padStart(4, '0')}-${pad(m)}-${pad(d)}`;
}

/** Local calendar date of a JS Date. */
export function dateToISO(date: Date): ISODate {
  return makeISO(date.getFullYear(), date.getMonth() + 1, date.getDate());
}

/**
 * Local calendar date of a stored timestamp. Never use `timestamp.slice(0, 10)`: that is the UTC
 * date, which is the previous day for anything recorded between 00:00 and 03:30 Tehran time.
 */
export function localDateOf(isoDateTime: string): ISODate {
  return dateToISO(new Date(isoDateTime));
}

export function todayISO(now: Date = new Date()): ISODate {
  return dateToISO(now);
}

export function nowISO(): string {
  return new Date().toISOString();
}

/** Day number (days since Unix epoch) — timezone independent. */
export function dayNumber(iso: ISODate): number {
  const { y, m, d } = parseISO(iso);
  return Math.round(Date.UTC(y, m - 1, d) / 86400000);
}

export function fromDayNumber(n: number): ISODate {
  const dt = new Date(n * 86400000);
  return makeISO(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
}

export function addDays(iso: ISODate, days: number): ISODate {
  return fromDayNumber(dayNumber(iso) + days);
}

/** Number of days from `from` to `to` (positive when `to` is later). */
export function diffDays(to: ISODate, from: ISODate): number {
  return dayNumber(to) - dayNumber(from);
}

/** Adds Gregorian months, clamping to the month end (Jan 31 + 1 month → Feb 28/29). */
export function addMonthsGregorian(iso: ISODate, months: number): ISODate {
  const { y, m, d } = parseISO(iso);
  const total = y * 12 + (m - 1) + months;
  const ny = Math.floor(total / 12);
  const nm = (total % 12) + 1;
  const last = new Date(Date.UTC(ny, nm, 0)).getUTCDate();
  return makeISO(ny, nm, Math.min(d, last));
}

/** Adds Jalali months (the natural "monthly" for Persian users), clamping to month end. */
export function addMonths(iso: ISODate, months: number): ISODate {
  const j = isoToJalali(iso);
  const total = j.jy * 12 + (j.jm - 1) + months;
  const jy = Math.floor(total / 12);
  const jm = (total % 12) + 1;
  let jd = j.jd;
  while (!isValidJalaliDate(jy, jm, jd)) jd -= 1;
  return jalaliToISO(jy, jm, jd);
}

/** 0 = Saturday … 6 = Friday */
export function weekdayIndex(iso: ISODate): number {
  const { y, m, d } = parseISO(iso);
  const jsDay = new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0 = Sunday
  return (jsDay + 1) % 7;
}

export function isoToJalali(iso: ISODate): JalaliDate {
  const { y, m, d } = parseISO(iso);
  return toJalali(y, m, d);
}

export function jalaliToISO(jy: number, jm: number, jd: number): ISODate {
  const g = toGregorian(jy, jm, jd);
  return makeISO(g.gy, g.gm, g.gd);
}

/** "۱۴۰۵/۰۷/۰۶" */
export function formatJalaliShort(iso: ISODate | null | undefined): string {
  if (!iso || !isISODate(iso)) return '—';
  const j = isoToJalali(iso);
  return faDigits(`${j.jy}/${pad(j.jm)}/${pad(j.jd)}`);
}

let shortStyle = false;
/** User preference: show dates as ۱۴۰۵/۰۷/۰۶ instead of ۶ مهر ۱۴۰۵ in lists. */
export function setDateStyle(style: 'long' | 'short') {
  shortStyle = style === 'short';
}

/** Date in the user's preferred style (used by list/table cells). */
export function formatDatePref(iso: ISODate | null | undefined): string {
  return shortStyle ? formatJalaliShort(iso) : formatJalali(iso);
}

/** "۶ مهر ۱۴۰۵" */
export function formatJalali(iso: ISODate | null | undefined, opts: { weekday?: boolean; year?: boolean } = {}): string {
  if (!iso || !isISODate(iso)) return '—';
  const j = isoToJalali(iso);
  const parts = [`${faDigits(j.jd)} ${JALALI_MONTHS[j.jm - 1]}`];
  if (opts.year !== false) parts.push(faDigits(j.jy));
  const s = parts.join(' ');
  return opts.weekday ? `${WEEKDAYS[weekdayIndex(iso)]} ${s}` : s;
}

export function formatJalaliMonth(jy: number, jm: number): string {
  return `${JALALI_MONTHS[jm - 1]} ${faDigits(jy)}`;
}

/** Formats a stored timestamp in local time: "۶ مهر ۱۴۰۵، ۱۴:۳۰" */
export function formatDateTime(isoDateTime: string | null | undefined): string {
  if (!isoDateTime) return '—';
  const dt = new Date(isoDateTime);
  if (Number.isNaN(dt.getTime())) return '—';
  return `${formatJalali(dateToISO(dt))}، ${faDigits(`${pad(dt.getHours())}:${pad(dt.getMinutes())}`)}`;
}

export function formatTime(time: string | null | undefined): string {
  if (!time) return '';
  return faDigits(time);
}

/** Relative day label: امروز / فردا / دیروز / ۳ روز دیگر / ۲ روز پیش */
export function relativeDay(iso: ISODate, today: ISODate): string {
  const diff = diffDays(iso, today);
  if (diff === 0) return 'امروز';
  if (diff === 1) return 'فردا';
  if (diff === -1) return 'دیروز';
  if (diff === 2) return 'پس‌فردا';
  if (diff > 0) return `${faDigits(diff)} روز دیگر`;
  return `${faDigits(-diff)} روز پیش`;
}

/** Explains a due date in plain language, e.g. "۲ روز تا موعد" or "۳ روز عقب‌افتاده". */
export function dueReason(iso: ISODate, today: ISODate, noun = 'موعد'): string {
  const diff = diffDays(iso, today);
  if (diff === 0) return `${noun} امروز است`;
  if (diff === 1) return `${noun} فردا است`;
  if (diff > 0) return `${faDigits(diff)} روز تا ${noun}`;
  return `${faDigits(-diff)} روز از ${noun} گذشته`;
}

export type DueState = 'overdue' | 'today' | 'soon' | 'later' | 'none';

export function dueState(iso: ISODate | null | undefined, today: ISODate, soonDays = 3): DueState {
  if (!iso) return 'none';
  const diff = diffDays(iso, today);
  if (diff < 0) return 'overdue';
  if (diff === 0) return 'today';
  if (diff <= soonDays) return 'soon';
  return 'later';
}

// ----- Ranges ---------------------------------------------------------------

export interface DateRange {
  from: ISODate;
  to: ISODate; // inclusive
}

export function inRange(iso: ISODate, range: DateRange): boolean {
  return iso >= range.from && iso <= range.to;
}

export function jalaliMonthRange(jy: number, jm: number): DateRange {
  const from = jalaliToISO(jy, jm, 1);
  return { from, to: jalaliToISO(jy, jm, jalaliMonthLength(jy, jm)) };
}

export function monthRangeOf(iso: ISODate): DateRange {
  const j = isoToJalali(iso);
  return jalaliMonthRange(j.jy, j.jm);
}

export function weekRangeOf(iso: ISODate): DateRange {
  const from = addDays(iso, -weekdayIndex(iso));
  return { from, to: addDays(from, 6) };
}

export function yearRangeOf(iso: ISODate): DateRange {
  const j = isoToJalali(iso);
  const from = jalaliToISO(j.jy, 1, 1);
  const to = addDays(jalaliToISO(j.jy + 1, 1, 1), -1);
  return { from, to };
}

export type RangePreset = 'this_week' | 'this_month' | 'last_month' | 'this_year' | 'last_30' | 'custom';

export const RANGE_PRESET_LABELS: Record<RangePreset, string> = {
  this_week: 'این هفته',
  this_month: 'این ماه',
  last_month: 'ماه گذشته',
  this_year: 'امسال',
  last_30: '۳۰ روز اخیر',
  custom: 'بازه دلخواه',
};

export function presetRange(preset: Exclude<RangePreset, 'custom'>, today: ISODate): DateRange {
  switch (preset) {
    case 'this_week':
      return weekRangeOf(today);
    case 'this_month':
      return monthRangeOf(today);
    case 'last_month': {
      const j = isoToJalali(today);
      const jm = j.jm === 1 ? 12 : j.jm - 1;
      const jy = j.jm === 1 ? j.jy - 1 : j.jy;
      return jalaliMonthRange(jy, jm);
    }
    case 'this_year':
      return yearRangeOf(today);
    case 'last_30':
      return { from: addDays(today, -29), to: today };
  }
}

/** Lists each day in a range (inclusive). */
export function eachDay(range: DateRange): ISODate[] {
  const out: ISODate[] = [];
  const start = dayNumber(range.from);
  const end = dayNumber(range.to);
  for (let n = start; n <= end; n++) out.push(fromDayNumber(n));
  return out;
}

/** Lists Jalali months (jy, jm) overlapping a range. */
export function eachJalaliMonth(range: DateRange): { jy: number; jm: number; range: DateRange }[] {
  const out: { jy: number; jm: number; range: DateRange }[] = [];
  let cur = isoToJalali(range.from);
  const end = isoToJalali(range.to);
  let guard = 0;
  while ((cur.jy < end.jy || (cur.jy === end.jy && cur.jm <= end.jm)) && guard < 600) {
    out.push({ jy: cur.jy, jm: cur.jm, range: jalaliMonthRange(cur.jy, cur.jm) });
    cur = cur.jm === 12 ? { jy: cur.jy + 1, jm: 1, jd: 1 } : { jy: cur.jy, jm: cur.jm + 1, jd: 1 };
    guard++;
  }
  return out;
}

/** Parses a user typed Jalali date like "1405/7/6" or "۱۴۰۵-۰۷-۰۶". Returns ISO or null. */
export function parseJalaliInput(input: string): ISODate | null {
  const s = input
    .trim()
    .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
  const m = /^(\d{2,4})[/\-.](\d{1,2})[/\-.](\d{1,2})$/.exec(s);
  if (!m) return null;
  let jy = Number(m[1]);
  if (jy < 100) jy += 1400;
  const jm = Number(m[2]);
  const jd = Number(m[3]);
  if (!isValidJalaliDate(jy, jm, jd)) return null;
  return jalaliToISO(jy, jm, jd);
}

export function isValidTime(t: string | null | undefined): boolean {
  if (!t) return true;
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(t);
}
