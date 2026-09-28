import { toEnDigits } from './digits';

/** Normalises Persian/Arabic text for searching: unifies ی/ي, ک/ك, removes diacritics & ZWNJ, digits. */
export function normalizeText(s: string | null | undefined): string {
  if (!s) return '';
  return toEnDigits(String(s))
    .toLowerCase()
    .replace(/[يى]/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/[ةۀ]/g, 'ه')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ؤ/g, 'و')
    .replace(/[ً-ٰٟ]/g, '')
    // thousands separators between digits: "1,500,000" / "۱٬۵۰۰٬۰۰۰" match 1500000
    .replace(/(\d)[,٬،](?=\d)/g, '$1')
    // ZWNJ: "می‌شود" matches "میشود" and "می شود" (both sides normalise the same way)
    .replace(/‌/g, '')
    .replace(/[‏‎]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function matchesQuery(query: string, ...fields: (string | null | undefined | string[])[]): boolean {
  const q = normalizeText(query);
  if (!q) return true;
  const hay = normalizeText(fields.flat().filter(Boolean).join(' '));
  return q.split(' ').every((part) => hay.includes(part));
}

/** Validates http(s) URLs; returns normalised URL or null. Adds https:// when the scheme is missing. */
export function normalizeUrl(input: string): string | null {
  const s = input.trim();
  if (!s) return null;
  const withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(s) ? s : `https://${s}`;
  try {
    const u = new URL(withScheme);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
    if (!u.hostname.includes('.') && u.hostname !== 'localhost') return null;
    return u.toString();
  } catch {
    return null;
  }
}

/** Safe for href: only http(s), tel and whatsapp links are allowed. */
export function safeHref(url: string | null | undefined): string | undefined {
  if (!url) return undefined;
  return /^(https?:|tel:|mailto:)/i.test(url) ? url : undefined;
}

export function phoneHref(phone: string | null | undefined): string | undefined {
  if (!phone) return undefined;
  const digits = toEnDigits(phone).replace(/[^\d+]/g, '');
  return digits ? `tel:${digits}` : undefined;
}

/** WhatsApp deep link. Iranian mobiles starting with 09 are converted to +989… */
export function whatsappHref(phone: string | null | undefined): string | undefined {
  if (!phone) return undefined;
  let digits = toEnDigits(phone).replace(/[^\d]/g, '');
  if (digits.startsWith('00')) digits = digits.slice(2);
  else if (digits.startsWith('0')) digits = '98' + digits.slice(1);
  return digits.length >= 8 ? `https://wa.me/${digits}` : undefined;
}

export function instagramHref(handle: string | null | undefined): string | undefined {
  if (!handle) return undefined;
  const h = handle.trim().replace(/^@/, '').replace(/^https?:\/\/(www\.)?instagram\.com\//, '').replace(/\/$/, '');
  return /^[\w.]+$/.test(h) ? `https://instagram.com/${h}` : undefined;
}

export function parseTags(input: string): string[] {
  return Array.from(
    new Set(
      input
        .split(/[,،#\n]/)
        .map((t) => t.trim())
        .filter(Boolean),
    ),
  );
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

export function isValidPhone(phone: string): boolean {
  const d = toEnDigits(phone).replace(/[\s\-()]/g, '');
  return /^\+?\d{7,15}$/.test(d);
}
