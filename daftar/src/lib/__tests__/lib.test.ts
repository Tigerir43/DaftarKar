import { describe, expect, it } from 'vitest';
import { toGregorian, toJalali, isLeapJalaliYear, jalaliMonthLength } from '../jalali';
import {
  addDays,
  addMonths,
  diffDays,
  dueReason,
  formatJalali,
  formatJalaliShort,
  isISODate,
  jalaliToISO,
  monthRangeOf,
  parseJalaliInput,
  presetRange,
  relativeDay,
  weekRangeOf,
  weekdayIndex,
} from '../dates';
import { formatMoney, parseAmount, splitAmount, isValidAmount, formatMoneyCompact } from '../money';
import { formatNumber, formatPercent, toEnDigits } from '../digits';
import { advanceSchedule, generateSchedule, stepRecurrence } from '../recurrence';
import { numberToWords } from '../words';
import { matchesQuery, normalizeText, normalizeUrl, whatsappHref } from '../text';
import { toCsv } from '../csv';

describe('jalali conversion', () => {
  it('converts known dates both ways', () => {
    expect(toJalali(2026, 9, 28)).toEqual({ jy: 1405, jm: 7, jd: 6 });
    expect(toJalali(2026, 3, 21)).toEqual({ jy: 1405, jm: 1, jd: 1 });
    expect(toJalali(2025, 3, 20)).toEqual({ jy: 1403, jm: 12, jd: 30 });
    expect(toGregorian(1405, 7, 6)).toEqual({ gy: 2026, gm: 9, gd: 28 });
    expect(toGregorian(1399, 1, 1)).toEqual({ gy: 2020, gm: 3, gd: 20 });
  });
  it('round-trips every day across several years', () => {
    let iso = '2019-01-01';
    for (let i = 0; i < 365 * 8; i++) {
      const [y, m, d] = iso.split('-').map(Number);
      const j = toJalali(y, m, d);
      expect(jalaliToISO(j.jy, j.jm, j.jd)).toBe(iso);
      iso = addDays(iso, 1);
    }
  });
  it('knows leap years and month lengths', () => {
    expect(isLeapJalaliYear(1403)).toBe(true);
    expect(isLeapJalaliYear(1404)).toBe(false);
    expect(jalaliMonthLength(1403, 12)).toBe(30);
    expect(jalaliMonthLength(1404, 12)).toBe(29);
    expect(jalaliMonthLength(1405, 1)).toBe(31);
    expect(jalaliMonthLength(1405, 8)).toBe(30);
  });
});

describe('date helpers', () => {
  it('validates ISO dates', () => {
    expect(isISODate('2026-09-28')).toBe(true);
    expect(isISODate('2026-02-30')).toBe(false);
    expect(isISODate('1405/07/06')).toBe(false);
  });
  it('formats in Persian', () => {
    expect(formatJalali('2026-09-28')).toBe('۶ مهر ۱۴۰۵');
    expect(formatJalaliShort('2026-09-28')).toBe('۱۴۰۵/۰۷/۰۶');
    expect(formatJalali('2026-09-28', { weekday: true })).toBe('دوشنبه ۶ مهر ۱۴۰۵');
  });
  it('computes relative labels & due reasons', () => {
    const t = '2026-09-28';
    expect(relativeDay(t, t)).toBe('امروز');
    expect(relativeDay('2026-09-29', t)).toBe('فردا');
    expect(relativeDay('2026-10-01', t)).toBe('۳ روز دیگر');
    expect(relativeDay('2026-09-26', t)).toBe('۲ روز پیش');
    expect(dueReason('2026-09-30', t)).toBe('۲ روز تا موعد');
    expect(dueReason('2026-09-25', t)).toBe('۳ روز از موعد گذشته');
  });
  it('does date arithmetic across month / year boundaries', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(diffDays('2027-01-01', '2026-12-25')).toBe(7);
    // Jalali month arithmetic: 31 Shahrivar + 1 month → 30 Mehr (clamped)
    expect(addMonths(jalaliToISO(1405, 6, 31), 1)).toBe(jalaliToISO(1405, 7, 30));
    expect(addMonths(jalaliToISO(1405, 1, 15), 12)).toBe(jalaliToISO(1406, 1, 15));
  });
  it('week starts on Saturday and month ranges are Jalali', () => {
    expect(weekdayIndex('2026-09-26')).toBe(0); // Saturday
    expect(weekRangeOf('2026-09-28')).toEqual({ from: '2026-09-26', to: '2026-10-02' });
    expect(monthRangeOf('2026-09-28')).toEqual({ from: jalaliToISO(1405, 7, 1), to: jalaliToISO(1405, 7, 30) });
    expect(presetRange('last_month', '2026-09-28')).toEqual({ from: jalaliToISO(1405, 6, 1), to: jalaliToISO(1405, 6, 31) });
    expect(presetRange('this_year', '2026-09-28')).toEqual({ from: jalaliToISO(1405, 1, 1), to: jalaliToISO(1405, 12, 29) });
  });
  it('parses typed Jalali dates', () => {
    expect(parseJalaliInput('1405/7/6')).toBe('2026-09-28');
    expect(parseJalaliInput('۱۴۰۵/۰۷/۰۶')).toBe('2026-09-28');
    expect(parseJalaliInput('05-07-06')).toBe('2026-09-28');
    expect(parseJalaliInput('1404/12/30')).toBeNull(); // 1404 is not leap
    expect(parseJalaliInput('abc')).toBeNull();
  });
});

describe('money', () => {
  it('parses Persian & Latin input safely', () => {
    expect(parseAmount('۱٬۵۰۰٬۰۰۰')).toBe(1_500_000);
    expect(parseAmount('1,500,000')).toBe(1_500_000);
    expect(parseAmount(' 2500 ')).toBe(2500);
    expect(parseAmount('12.5')).toBeNull();
    expect(parseAmount('-5')).toBeNull();
    expect(parseAmount('abc')).toBeNull();
    expect(parseAmount('')).toBeNull();
  });
  it('validates amounts as positive safe integers', () => {
    expect(isValidAmount(10)).toBe(true);
    expect(isValidAmount(0)).toBe(false);
    expect(isValidAmount(0, { allowZero: true })).toBe(true);
    expect(isValidAmount(1.5)).toBe(false);
    expect(isValidAmount(-1)).toBe(false);
    expect(isValidAmount(Number.NaN)).toBe(false);
  });
  it('formats with separators and currency', () => {
    expect(formatMoney(1_500_000)).toBe('۱٬۵۰۰٬۰۰۰ تومان');
    expect(formatMoney(-2500)).toBe('−۲٬۵۰۰ تومان');
    expect(formatNumber(1234567)).toBe('۱٬۲۳۴٬۵۶۷');
    expect(formatPercent(42.4)).toBe('۴۲٪');
    expect(formatMoneyCompact(1_500_000)).toBe('۱٫۵ میلیون');
    expect(formatMoneyCompact(200_000)).toBe('۲۰۰ هزار');
  });
  it('splits totals into installments that always sum exactly', () => {
    expect(splitAmount(10_000_000, 3)).toEqual([3_333_333, 3_333_333, 3_333_334]);
    for (const [t, n] of [
      [1_000_001, 7],
      [36_000_000, 12],
      [5, 5],
    ]) {
      expect(splitAmount(t, n).reduce((a, b) => a + b, 0)).toBe(t);
    }
    expect(() => splitAmount(100, 0)).toThrow();
  });
  it('writes numbers as Persian words', () => {
    expect(numberToWords(1_500_000)).toBe('یک میلیون و پانصد هزار');
    expect(numberToWords(0)).toBe('صفر');
    expect(numberToWords(215)).toBe('دویست و پانزده');
  });
});

describe('recurrence', () => {
  it('steps by frequency', () => {
    expect(stepRecurrence('2026-09-28', { frequency: 'daily' })).toBe('2026-09-29');
    expect(stepRecurrence('2026-09-28', { frequency: 'every_3_days' })).toBe('2026-10-01');
    expect(stepRecurrence('2026-09-28', { frequency: 'biweekly' })).toBe('2026-10-12');
    expect(stepRecurrence('2026-09-28', { frequency: 'custom', intervalDays: 10 })).toBe('2026-10-08');
  });
  it('keeps the anchor and reports missed occurrences', () => {
    // due 3 days ago, daily: completing today skips the 2 in-between days (missed) → next is tomorrow
    const r = advanceSchedule('2026-09-25', '2026-09-28', { frequency: 'daily' });
    expect(r.next).toBe('2026-09-29');
    expect(r.missed).toEqual(['2026-09-26', '2026-09-27']);
    // on time
    expect(advanceSchedule('2026-09-28', '2026-09-28', { frequency: 'weekly' })).toEqual({ next: '2026-10-05', missed: [] });
    // early completion keeps the schedule
    expect(advanceSchedule('2026-10-01', '2026-09-28', { frequency: 'weekly' }).next).toBe('2026-10-08');
  });
  it('generates monthly schedules without day drift', () => {
    const first = jalaliToISO(1405, 1, 31);
    const s = generateSchedule(first, 8, { frequency: 'monthly' });
    expect(s[6]).toBe(jalaliToISO(1405, 7, 30));
    expect(s[1]).toBe(jalaliToISO(1405, 2, 31));
  });
});

describe('text', () => {
  it('normalises Arabic/Persian variants for search', () => {
    expect(normalizeText('علي كريمي')).toBe(normalizeText('علی کریمی'));
    expect(matchesQuery('کریمی ۰۹۱۲', 'نرگس كريمي', '09121234567')).toBe(true);
    expect(matchesQuery('xyz', 'نرگس')).toBe(false);
  });
  it('validates URLs', () => {
    expect(normalizeUrl('example.com')).toBe('https://example.com/');
    expect(normalizeUrl('javascript:alert(1)')).toBeNull();
    expect(normalizeUrl('not a url')).toBeNull();
  });
  it('builds WhatsApp links for Iranian mobiles', () => {
    expect(whatsappHref('0912 123 4567')).toBe('https://wa.me/989121234567');
    expect(toEnDigits('۰۹۱۲')).toBe('0912');
  });
  it('escapes CSV and neutralises formulas', () => {
    const csv = toCsv([{ a: '=SUM(A1)', b: 'x,"y"' }], [
      { header: 'A', value: (r) => r.a },
      { header: 'B', value: (r) => r.b },
    ]);
    expect(csv).toContain("'=SUM(A1)");
    expect(csv).toContain('"x,""y"""');
  });
});
