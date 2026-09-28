const FA = '۰۱۲۳۴۵۶۷۸۹';
const AR = '٠١٢٣٤٥٦٧٨٩';

let useFaDigits = true;

/** Configure whether numbers are rendered with Persian digits (default) or Latin digits. */
export function setDigitStyle(style: 'fa' | 'en') {
  useFaDigits = style === 'fa';
}

export function getDigitStyle(): 'fa' | 'en' {
  return useFaDigits ? 'fa' : 'en';
}

/** Converts Latin digits in a string to Persian digits (respecting the digit-style setting). */
export function faDigits(input: string | number): string {
  const s = String(input);
  if (!useFaDigits) return s;
  return s.replace(/[0-9]/g, (d) => FA[Number(d)]);
}

/** Always converts to Persian digits regardless of setting. */
export function toFaDigitsAlways(input: string | number): string {
  return String(input).replace(/[0-9]/g, (d) => FA[Number(d)]);
}

/** Normalises Persian and Arabic-Indic digits to Latin digits. */
export function toEnDigits(input: string): string {
  return input
    .replace(/[۰-۹]/g, (d) => String(FA.indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String(AR.indexOf(d)));
}

/** Formats an integer with thousands separators (Persian ٬ or Latin ,). */
export function formatNumber(n: number): string {
  if (!Number.isFinite(n)) return '—';
  const neg = n < 0;
  const abs = Math.abs(Math.trunc(n));
  const grouped = abs.toString().replace(/\B(?=(\d{3})+(?!\d))/g, useFaDigits ? '٬' : ',');
  return (neg ? '−' : '') + faDigits(grouped);
}

export function formatPercent(value: number | null | undefined, fractionDigits = 0): string {
  if (value == null || !Number.isFinite(value)) return '—';
  const fixed = value.toFixed(fractionDigits);
  const s = fractionDigits > 0 ? fixed.replace('.', useFaDigits ? '٫' : '.') : fixed;
  return `${faDigits(s)}٪`;
}
