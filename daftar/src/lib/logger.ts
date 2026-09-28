/** Internal technical logger. Errors are kept in memory (and the console) for debugging — never shown raw to the user. */
export interface LogEntry {
  at: string;
  level: 'error' | 'warn' | 'info';
  message: string;
  detail?: string;
}

const entries: LogEntry[] = [];
const MAX = 200;

function push(level: LogEntry['level'], message: string, err?: unknown) {
  const detail = err instanceof Error ? `${err.name}: ${err.message}\n${err.stack ?? ''}` : err != null ? String(err) : undefined;
  entries.push({ at: new Date().toISOString(), level, message, detail });
  if (entries.length > MAX) entries.shift();
  if (import.meta.env?.MODE !== 'test') {
    // eslint-disable-next-line no-console -- this module is the app's single console sink
    const fn = level === 'error' ? console.error : level === 'warn' ? console.warn : console.info;
    fn(`[دفتر کار] ${message}`, err ?? '');
  }
}

export const logger = {
  error: (message: string, err?: unknown) => push('error', message, err),
  warn: (message: string, err?: unknown) => push('warn', message, err),
  info: (message: string, err?: unknown) => push('info', message, err),
  entries: () => [...entries],
};
