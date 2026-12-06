/**
 * Who makes the app. Only details that are published and verified belong here: the developer's name and
 * official web site. No postal address, phone number or e-mail is listed on purpose.
 */
export const DEVELOPER = {
  name: 'سورا دیجیتال',
  latinName: 'Sora Digital',
  website: 'https://soradigital.ir',
} as const;

const OFFICIAL_HOST = 'soradigital.ir';

/**
 * The address to open for the developer's site, or null when it is not a plain https address on the
 * official host (no other scheme, host, port or embedded credentials). The page only renders the link
 * when this passes, and on Android the system bridge checks the scheme again before opening the browser.
 */
export function officialSiteHref(address: string): string | null {
  let url: URL;
  try {
    url = new URL(address);
  } catch {
    return null;
  }
  const ok = url.protocol === 'https:' && url.hostname === OFFICIAL_HOST && url.port === '' && url.username === '' && url.password === '';
  return ok ? url.href : null;
}

/** The site's address as people read it: no scheme, no trailing slash. */
export const displayAddress = (href: string) => href.replace(/^https:\/\//, '').replace(/\/$/, '');
