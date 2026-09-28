import { DaftarDB, setDb } from '@/db/db';
import { ensureDefaults } from '@/db/defaults';

let counter = 0;

/** A brand-new isolated database with default categories, channels and two starter accounts. */
export async function freshDb(): Promise<DaftarDB> {
  const db = new DaftarDB(`test-${Date.now()}-${counter++}`);
  setDb(db);
  await ensureDefaults(db);
  return db;
}

export async function cat(db: DaftarDB, kind: string, name: string) {
  const c = (await db.categories.toArray()).find((x) => x.kind === kind && x.name === name);
  if (!c) throw new Error(`category ${kind}/${name} missing`);
  return c.id;
}
