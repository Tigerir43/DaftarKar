import { getAppMode, getDb } from '@/db/db';
import { ensureDefaults } from '@/db/defaults';
import { seedDemoData } from '@/db/seed';
import { startDataSync } from '@/store/data';
import { logger } from '@/lib/logger';

/** Opens the local database, creates defaults (or demo data in demo mode) and starts live sync. */
export async function boot() {
  const db = getDb();
  await db.open();
  if (getAppMode() === 'demo') {
    if (!(await db.app_settings.get('app'))) await seedDemoData(db);
  } else {
    await ensureDefaults(db);
  }
  startDataSync(db);
  // ask the browser not to evict local data under storage pressure
  try {
    if (navigator.storage?.persist && !(await navigator.storage.persisted())) await navigator.storage.persist();
  } catch (e) {
    logger.warn('درخواست ذخیره‌سازی ماندگار ناموفق بود', e);
  }
}

/** Deletes and re-seeds the demo database. */
export async function resetDemo() {
  const db = getDb();
  db.close();
  await db.delete();
  await db.open();
  await seedDemoData(db);
  startDataSync(db);
}
