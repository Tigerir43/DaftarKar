import type { AiTool, ID, Idea, IdeaStatus, Note, PricingType, Priority } from '@/db/types';
import { IDEA_STATUS, PRICING_TYPE } from '@/domain/labels';
import { normalizeUrl } from '@/lib/text';
import { assert, db, logActivity, newId, now, optAmount, optDate, optText, requireRef, requireText } from './base';
import { createProject, createTask } from './projects';

// ------------------------------------------------------------------ ideas

export interface IdeaInput {
  title: string;
  description?: string;
  categoryId?: ID | null;
  priority?: Priority;
  status?: IdeaStatus;
  potentialCost?: number | null;
  potentialRevenue?: number | null;
  plannedDate?: string | null;
  notes?: string;
  links?: string[];
}

function validateLinks(links: string[] | undefined): string[] {
  return (links ?? [])
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => {
      const u = normalizeUrl(l);
      assert(u, `لینک «${l}» معتبر نیست.`);
      return u;
    });
}

async function validateIdea(input: IdeaInput) {
  const status = input.status ?? 'idea';
  assert(status in IDEA_STATUS, 'وضعیت ایده نامعتبر است.');
  if (input.categoryId) {
    const c = await db().categories.get(input.categoryId);
    assert(c && c.kind === 'idea', 'دسته ایده نامعتبر است.');
  }
  return {
    title: requireText(input.title, 'عنوان ایده', 300),
    description: optText(input.description),
    categoryId: input.categoryId || null,
    priority: input.priority ?? 'medium',
    status,
    potentialCost: optAmount(input.potentialCost, 'هزینه احتمالی'),
    potentialRevenue: optAmount(input.potentialRevenue, 'درآمد احتمالی'),
    plannedDate: optDate(input.plannedDate, 'تاریخ برنامه‌ریزی'),
    notes: optText(input.notes),
    links: validateLinks(input.links),
  };
}

export async function createIdea(input: IdeaInput): Promise<Idea> {
  const ts = now();
  const idea: Idea = { id: newId(), ...(await validateIdea(input)), projectId: null, taskId: null, createdAt: ts, updatedAt: ts, deletedAt: null };
  await db().ideas.add(idea);
  return idea;
}

export async function updateIdea(id: ID, input: IdeaInput) {
  await db().ideas.update(id, { ...(await validateIdea(input)), updatedAt: now() });
}

export async function setIdeaStatus(id: ID, status: IdeaStatus) {
  await db().ideas.update(id, { status, updatedAt: now() });
}

export async function convertIdeaToProject(id: ID) {
  const d = db();
  const idea = await d.ideas.get(id);
  assert(idea && !idea.deletedAt, 'ایده پیدا نشد.');
  assert(!idea.projectId, 'این ایده قبلاً به پروژه تبدیل شده است.');
  const project = await createProject({
    name: idea.title,
    description: idea.description,
    status: 'idea',
    priority: idea.priority,
    budget: idea.potentialCost,
    startDate: idea.plannedDate,
    notes: [idea.notes, ...idea.links].filter(Boolean).join('\n'),
    progressMode: 'tasks',
  });
  await d.ideas.update(id, { projectId: project.id, status: idea.status === 'idea' || idea.status === 'researching' ? 'planned' : idea.status, updatedAt: now() });
  await logActivity({ entityType: 'project', entityId: project.id, action: 'converted', message: `پروژه از ایده «${idea.title}» ایجاد شد`, projectId: project.id });
  return project;
}

export async function convertIdeaToTask(id: ID) {
  const d = db();
  const idea = await d.ideas.get(id);
  assert(idea && !idea.deletedAt, 'ایده پیدا نشد.');
  assert(!idea.taskId, 'این ایده قبلاً به تسک تبدیل شده است.');
  const task = await createTask({
    title: idea.title,
    description: idea.description,
    priority: idea.priority,
    dueDate: idea.plannedDate,
    ideaId: idea.id,
    notes: idea.notes,
  });
  await d.ideas.update(id, { taskId: task.id, status: idea.status === 'idea' ? 'planned' : idea.status, updatedAt: now() });
  return task;
}

// ------------------------------------------------------------------ AI tools

export interface AiToolInput {
  name: string;
  url: string;
  categoryId?: ID | null;
  description?: string;
  whatItDoes?: string;
  pricingType?: PricingType;
  priceNotes?: string;
  favorite?: boolean;
  rating?: number | null;
  tags?: string[];
  notes?: string;
  isActive?: boolean;
}

async function validateTool(input: AiToolInput, exceptId?: ID) {
  const url = normalizeUrl(input.url ?? '');
  assert(url, 'آدرس وب‌سایت معتبر نیست (مثال: example.com).');
  const pricingType = input.pricingType ?? 'unknown';
  assert(pricingType in PRICING_TYPE, 'نوع قیمت‌گذاری نامعتبر است.');
  const rating = input.rating ?? null;
  assert(rating == null || (Number.isInteger(rating) && rating >= 1 && rating <= 5), 'امتیاز باید بین ۱ تا ۵ باشد.');
  if (input.categoryId) {
    const c = await db().categories.get(input.categoryId);
    assert(c && c.kind === 'aiTool', 'دسته ابزار نامعتبر است.');
  }
  const dup = (await db().ai_tools.toArray()).find((t) => !t.deletedAt && t.id !== exceptId && t.url === url);
  assert(!dup, `این آدرس قبلاً با نام «${dup?.name}» ثبت شده است.`);
  return {
    name: requireText(input.name, 'نام ابزار', 150),
    url,
    categoryId: input.categoryId || null,
    description: optText(input.description, 3000),
    whatItDoes: optText(input.whatItDoes, 3000),
    pricingType,
    priceNotes: optText(input.priceNotes, 500),
    favorite: !!input.favorite,
    rating,
    tags: (input.tags ?? []).map((t) => t.trim()).filter(Boolean).slice(0, 30),
    notes: optText(input.notes),
    isActive: input.isActive ?? true,
  };
}

export async function createAiTool(input: AiToolInput): Promise<AiTool> {
  const ts = now();
  const t: AiTool = { id: newId(), ...(await validateTool(input)), createdAt: ts, updatedAt: ts, deletedAt: null };
  await db().ai_tools.add(t);
  return t;
}

export async function updateAiTool(id: ID, input: AiToolInput) {
  await db().ai_tools.update(id, { ...(await validateTool(input, id)), updatedAt: now() });
}

export async function toggleAiToolFavorite(id: ID) {
  const t = await db().ai_tools.get(id);
  if (t) await db().ai_tools.update(id, { favorite: !t.favorite, updatedAt: now() });
}

// ------------------------------------------------------------------ notes

export interface NoteInput {
  title?: string;
  content?: string;
  categoryId?: ID | null;
  tags?: string[];
  customerId?: ID | null;
  projectId?: ID | null;
  ideaId?: ID | null;
  pinned?: boolean;
}

async function validateNote(input: NoteInput) {
  const d = db();
  const title = optText(input.title, 300);
  const content = optText(input.content, 100000);
  assert(title || content, 'عنوان یا متن یادداشت را وارد کنید.');
  if (input.categoryId) {
    const c = await d.categories.get(input.categoryId);
    assert(c && c.kind === 'note', 'دسته یادداشت نامعتبر است.');
  }
  return {
    title,
    content,
    categoryId: input.categoryId || null,
    tags: (input.tags ?? []).map((t) => t.trim()).filter(Boolean).slice(0, 30),
    customerId: await requireRef(d.customers, input.customerId, 'مشتری'),
    projectId: await requireRef(d.projects, input.projectId, 'پروژه'),
    ideaId: await requireRef(d.ideas, input.ideaId, 'ایده'),
    pinned: !!input.pinned,
  };
}

export async function createNote(input: NoteInput): Promise<Note> {
  const ts = now();
  const n: Note = { id: newId(), ...(await validateNote(input)), createdAt: ts, updatedAt: ts, deletedAt: null };
  await db().notes.add(n);
  if (n.projectId) await logActivity({ entityType: 'note', entityId: n.id, action: 'note', message: `یادداشت «${n.title || 'بدون عنوان'}» اضافه شد`, projectId: n.projectId, customerId: n.customerId });
  return n;
}

export async function updateNote(id: ID, input: NoteInput) {
  await db().notes.update(id, { ...(await validateNote(input)), updatedAt: now() });
}

export async function toggleNotePinned(id: ID) {
  const n = await db().notes.get(id);
  if (n) await db().notes.update(id, { pinned: !n.pinned, updatedAt: now() });
}
