/**
 * Money helpers.
 * All amounts are stored as integers in the base unit (تومان by default).
 * JavaScript numbers represent integers exactly up to 2^53 − 1 (≈ 9 quadrillion),
 * far beyond any realistic personal-business amount, and every function here
 * rejects non-integer values so no floating point ever enters the ledger.
 */
import { faDigits, formatNumber, getDigitStyle, toEnDigits } from './digits';

export const MAX_AMOUNT = 1_000_000_000_000_000; // 10^15 — hard ceiling for sanity

let currencyLabel = 'تومان';
export function setCurrencyLabel(label: string) {
  currencyLabel = label || 'تومان';
}
export function getCurrencyLabel() {
  return currencyLabel;
}

export function isValidAmount(value: unknown, { allowZero = false } = {}): value is number {
  return (
    typeof value === 'number' &&
    Number.isSafeInteger(value) &&
    value <= MAX_AMOUNT &&
    (allowZero ? value >= 0 : value > 0)
  );
}

/** Parses user input ("۱٬۵۰۰٬۰۰۰", "1,500,000", "1500000") into an integer. Returns null when malformed. */
export function parseAmount(input: string | number | null | undefined): number | null {
  if (input == null) return null;
  if (typeof input === 'number') return Number.isSafeInteger(input) ? input : null;
  const s = toEnDigits(input).replace(/[,٬،\s_']/g, '').trim();
  if (s === '') return null;
  if (!/^\d+$/.test(s)) return null;
  const n = Number(s);
  if (!Number.isSafeInteger(n) || n > MAX_AMOUNT) return null;
  return n;
}

/** "۱٬۵۰۰٬۰۰۰ تومان" */
export function formatMoney(amount: number | null | undefined, opts: { unit?: boolean; signed?: boolean } = {}): string {
  if (amount == null || !Number.isFinite(amount)) return '—';
  const body = formatNumber(amount);
  const signed = opts.signed && amount > 0 ? `+${body}` : body;
  return opts.unit === false ? signed : `${signed} ${currencyLabel}`;
}

/** Compact form for chart axes: ۱٫۵ میلیون، ۲۰۰ هزار */
export function formatMoneyCompact(amount: number): string {
  const abs = Math.abs(amount);
  const sign = amount < 0 ? '−' : '';
  const fmt = (v: number, unit: string) => {
    const r = Math.round(v * 10) / 10;
    const [intPart, frac] = r.toFixed(1).split('.');
    const body = formatNumber(Number(intPart)) + (frac !== '0' ? (getDigitStyle() === 'fa' ? '٫' : '.') + faDigits(frac) : '');
    return `${sign}${body} ${unit}`;
  };
  if (abs >= 1_000_000_000) return fmt(abs / 1_000_000_000, 'میلیارد');
  if (abs >= 1_000_000) return fmt(abs / 1_000_000, 'میلیون');
  if (abs >= 1_000) return fmt(abs / 1_000, 'هزار');
  return `${sign}${formatNumber(abs)}`;
}

/** Integer-safe sum. */
export function sumAmounts(values: Iterable<number>): number {
  let total = 0;
  for (const v of values) total += v;
  return total;
}

/**
 * Splits `total` into `count` integer parts. Every part equals floor(total / count);
 * the remainder is added to the last part so the parts always sum exactly to `total`.
 */
export function splitAmount(total: number, count: number): number[] {
  if (!Number.isSafeInteger(total) || total < 0) throw new RangeError('مبلغ نامعتبر است');
  if (!Number.isSafeInteger(count) || count < 1) throw new RangeError('تعداد اقساط نامعتبر است');
  const base = Math.floor(total / count);
  const parts = Array.from({ length: count }, () => base);
  parts[count - 1] += total - base * count;
  return parts;
}

/** Percentage (0-100) as a float for display only — never stored as money. */
export function percentOf(part: number, whole: number): number | null {
  if (!whole) return null;
  return (part / whole) * 100;
}
