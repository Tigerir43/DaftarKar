import type { AppSettings, Category, CategoryKind, ID } from '@/db/types';
import { PALETTE } from '@/db/defaults';
import { UserError } from '@/lib/errors';
import { assert, db, newId, now, requireText } from './base';

export async function updateSettings(patch: Partial<Omit<AppSettings, 'id'>>) {
  const d = db();
  await d.transaction('rw', d.app_settings, async () => {
    const cur = await d.app_settings.get('app');
    assert(cur, 'تنظیمات پیدا نشد.');
    await d.app_settings.put({ ...cur, ...patch, reminders: { ...cur.reminders, ...(patch.reminders ?? {}) }, id: 'app', updatedAt: now() });
  });
}

export async function createCategory(kind: CategoryKind, name: string, color?: string | null): Promise<Category> {
  const d = db();
  const n = requireText(name, 'نام دسته', 80);
  return d.transaction('rw', d.categories, async () => {
    const existing = await d.categories.where('[kind+name]').equals([kind, n]).first();
    if (existing) {
      if (existing.archived) {
        await d.categories.update(existing.id, { archived: false, updatedAt: now() });
        return { ...existing, archived: false };
      }
      throw new UserError('دسته‌ای با این نام وجود دارد.');
    }
    const count = await d.categories.where('kind').equals(kind).count();
    const ts = now();
    const c: Category = { id: newId(), kind, name: n, color: color ?? PALETTE[count % PALETTE.length], order: count, archived: false, createdAt: ts, updatedAt: ts };
    await d.categories.add(c);
    return c;
  });
}

export async function updateCategory(id: ID, patch: { name?: string; color?: string | null; archived?: boolean }) {
  const d = db();
  await d.transaction('rw', d.categories, async () => {
    const c = await d.categories.get(id);
    assert(c, 'دسته پیدا نشد.');
    const name = patch.name != null ? requireText(patch.name, 'نام دسته', 80) : c.name;
    if (name !== c.name) {
      const dup = await d.categories.where('[kind+name]').equals([c.kind, name]).first();
      assert(!dup, 'دسته‌ای با این نام وجود دارد.');
    }
    await d.categories.update(id, { name, color: patch.color !== undefined ? patch.color : c.color, archived: patch.archived ?? c.archived, updatedAt: now() });
  });
}

/** Number of records that reference a category (used to protect against destructive deletes). */
export async function categoryUsage(id: ID): Promise<number> {
  const d = db();
  const counts = await Promise.all([
    d.transactions.where('categoryId').equals(id).count(),
    d.projects.where('serviceTypeId').equals(id).count(),
    d.customers.where('typeId').equals(id).count(),
    d.growth_activities.where('categoryId').equals(id).count(),
    d.ai_tools.where('categoryId').equals(id).count(),
    d.ideas.where('categoryId').equals(id).count(),
    d.notes.where('categoryId').equals(id).count(),
    d.tasks.where('categoryId').equals(id).count(),
  ]);
  return counts.reduce((a, b) => a + b, 0);
}

/** Deletes an unused category; used categories are archived instead so historical records keep their label. */
export async function deleteCategory(id: ID): Promise<'deleted' | 'archived'> {
  const used = await categoryUsage(id);
  if (used > 0) {
    await updateCategory(id, { archived: true });
    return 'archived';
  }
  const d = db();
  await d.categories.delete(id);
  const s = await d.app_settings.get('app');
  if (s) {
    const patch: Partial<AppSettings> = {};
    if (s.defaultIncomeCategoryId === id) patch.defaultIncomeCategoryId = null;
    if (s.defaultExpenseCategoryId === id) patch.defaultExpenseCategoryId = null;
    if (s.advertisingCategoryId === id) patch.advertisingCategoryId = null;
    if (Object.keys(patch).length) await d.app_settings.update('app', patch);
  }
  return 'deleted';
}

export async function reorderCategories(ids: ID[]) {
  const d = db();
  await d.transaction('rw', d.categories, async () => {
    for (let i = 0; i < ids.length; i++) await d.categories.update(ids[i], { order: i });
  });
}
