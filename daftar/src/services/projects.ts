import type { Attachment, ID, Priority, Project, ProjectStatus, Task, TaskStatus } from '@/db/types';
import { PRIORITY, PROJECT_STATUS, TASK_STATUS } from '@/domain/labels';
import { addDays, formatJalali, todayISO } from '@/lib/dates';
import { normalizeUrl } from '@/lib/text';
import { assert, clampInt, db, logActivity, newId, now, optAmount, optDate, optText, optTime, requireRef, requireText } from './base';
import { syncRelativeReminders } from './reminders';

export interface ProjectInput {
  name: string;
  customerId?: ID | null;
  serviceTypeId?: ID | null;
  description?: string;
  startDate?: string | null;
  deadline?: string | null;
  budget?: number | null;
  contractValue?: number | null;
  status?: ProjectStatus;
  priority?: Priority;
  progress?: number;
  progressMode?: 'manual' | 'tasks';
  notes?: string;
  attachments?: Attachment[];
}

const PROJECT_TABLES = () => {
  const d = db();
  return [d.projects, d.customers, d.categories, d.activity_log, d.reminders];
};

async function validateProject(input: ProjectInput) {
  const d = db();
  const status = input.status ?? 'active';
  assert(status in PROJECT_STATUS, 'وضعیت پروژه نامعتبر است.');
  const priority = input.priority ?? 'medium';
  assert(priority in PRIORITY, 'اولویت نامعتبر است.');
  const startDate = optDate(input.startDate, 'تاریخ شروع');
  const deadline = optDate(input.deadline, 'موعد تحویل');
  assert(!startDate || !deadline || deadline >= startDate, 'موعد تحویل نمی‌تواند قبل از تاریخ شروع باشد.');
  if (input.serviceTypeId) {
    const c = await d.categories.get(input.serviceTypeId);
    assert(c && c.kind === 'project', 'نوع خدمت نامعتبر است.');
  }
  const attachments = (input.attachments ?? []).map((a) => {
    const name = requireText(a.name, 'نام پیوست', 200);
    const link = a.link ? normalizeUrl(a.link) : '';
    assert(link !== null, `لینک پیوست «${name}» معتبر نیست.`);
    return { id: a.id || newId(), name, link: link ?? '', note: optText(a.note, 500) };
  });
  return {
    name: requireText(input.name, 'نام پروژه', 200),
    customerId: await requireRef(d.customers, input.customerId, 'مشتری'),
    serviceTypeId: input.serviceTypeId || null,
    description: optText(input.description),
    startDate,
    deadline,
    budget: optAmount(input.budget, 'بودجه'),
    contractValue: optAmount(input.contractValue, 'مبلغ قرارداد'),
    status,
    priority,
    progress: clampInt(input.progress, 0, 100, 0),
    progressMode: input.progressMode ?? 'tasks',
    notes: optText(input.notes),
    attachments,
  };
}

export async function createProject(input: ProjectInput): Promise<Project> {
  const d = db();
  return d.transaction('rw', PROJECT_TABLES(), async () => {
    const data = await validateProject(input);
    const ts = now();
    const p: Project = {
      id: newId(),
      ...data,
      completedAt: data.status === 'completed' ? ts : null,
      archivedAt: null,
      createdAt: ts,
      updatedAt: ts,
      deletedAt: null,
    };
    await d.projects.add(p);
    await logActivity({ entityType: 'project', entityId: p.id, action: 'created', message: 'پروژه ایجاد شد', projectId: p.id, customerId: p.customerId });
    if (p.status === 'active') {
      await logActivity({ entityType: 'project', entityId: p.id, action: 'status', message: 'پروژه شروع شد', projectId: p.id, customerId: p.customerId });
    }
    return p;
  });
}

async function logProjectChanges(before: Project, after: ReturnType<typeof validateProject> extends Promise<infer R> ? R : never) {
  const base = { entityType: 'project' as const, entityId: before.id, projectId: before.id, customerId: after.customerId };
  if (before.status !== after.status) {
    const msg =
      after.status === 'completed'
        ? 'پروژه تکمیل شد'
        : after.status === 'active' && ['idea', 'negotiation', 'waiting_start'].includes(before.status)
          ? 'پروژه شروع شد'
          : `وضعیت از «${PROJECT_STATUS[before.status].label}» به «${PROJECT_STATUS[after.status].label}» تغییر کرد`;
    await logActivity({ ...base, action: after.status === 'completed' ? 'completed' : 'status', message: msg });
  }
  if (before.deadline !== after.deadline) {
    await logActivity({
      ...base,
      action: 'deadline',
      message: `موعد تحویل ${before.deadline ? `از ${formatJalali(before.deadline)} ` : ''}به ${after.deadline ? formatJalali(after.deadline) : 'بدون موعد'} تغییر کرد`,
    });
  }
  if (before.priority !== after.priority) {
    await logActivity({ ...base, action: 'updated', message: `اولویت به «${PRIORITY[after.priority].label}» تغییر کرد` });
  }
}

export async function updateProject(id: ID, input: ProjectInput): Promise<void> {
  const d = db();
  await d.transaction('rw', PROJECT_TABLES(), async () => {
    const before = await d.projects.get(id);
    assert(before && !before.deletedAt, 'پروژه پیدا نشد.');
    const data = await validateProject(input);
    const completedAt = data.status === 'completed' ? (before.completedAt ?? now()) : null;
    await d.projects.update(id, { ...data, completedAt, updatedAt: now() });
    await logProjectChanges(before, data);
    if (before.deadline !== data.deadline) await syncRelativeReminders('project', id, data.deadline);
  });
}

export async function setProjectStatus(id: ID, status: ProjectStatus) {
  const d = db();
  await d.transaction('rw', PROJECT_TABLES(), async () => {
    const p = await d.projects.get(id);
    assert(p && !p.deletedAt, 'پروژه پیدا نشد.');
    if (p.status === status) return;
    const next = { ...p, status };
    await d.projects.update(id, { status, completedAt: status === 'completed' ? (p.completedAt ?? now()) : null, updatedAt: now() });
    await logProjectChanges(p, next as never);
  });
}

export async function setProjectProgress(id: ID, progress: number) {
  await db().projects.update(id, { progress: clampInt(progress, 0, 100, 0), progressMode: 'manual', updatedAt: now() });
}

export async function setProjectArchived(id: ID, archived: boolean) {
  const d = db();
  await d.transaction('rw', [d.projects, d.activity_log], async () => {
    const p = await d.projects.get(id);
    assert(p, 'پروژه پیدا نشد.');
    await d.projects.update(id, { archivedAt: archived ? now() : null, updatedAt: now() });
    await logActivity({
      entityType: 'project',
      entityId: id,
      action: archived ? 'archived' : 'restored',
      message: archived ? 'پروژه بایگانی شد' : 'پروژه از بایگانی خارج شد',
      projectId: id,
      customerId: p.customerId,
    });
  });
}

export async function addProjectNote(projectId: ID, text: string) {
  const d = db();
  await d.transaction('rw', [d.notes, d.projects, d.activity_log], async () => {
    const p = await d.projects.get(projectId);
    assert(p, 'پروژه پیدا نشد.');
    const content = requireText(text, 'متن یادداشت', 20000);
    const ts = now();
    await d.notes.add({
      id: newId(),
      title: content.split('\n')[0].slice(0, 60),
      content,
      categoryId: null,
      tags: [],
      customerId: p.customerId,
      projectId,
      ideaId: null,
      pinned: false,
      createdAt: ts,
      updatedAt: ts,
      deletedAt: null,
    });
    await logActivity({ entityType: 'project', entityId: projectId, action: 'note', message: 'یادداشت اضافه شد', projectId, customerId: p.customerId });
  });
}

// ------------------------------------------------------------------ tasks

export interface TaskInput {
  title: string;
  description?: string;
  projectId?: ID | null;
  customerId?: ID | null;
  categoryId?: ID | null;
  ideaId?: ID | null;
  dueDate?: string | null;
  dueTime?: string | null;
  priority?: Priority;
  status?: TaskStatus;
  estimateMinutes?: number | null;
  notes?: string;
}

const TASK_TABLES = () => {
  const d = db();
  return [d.tasks, d.projects, d.customers, d.categories, d.ideas, d.activity_log, d.reminders];
};

async function validateTask(input: TaskInput) {
  const d = db();
  const status = input.status ?? 'todo';
  assert(status in TASK_STATUS, 'وضعیت تسک نامعتبر است.');
  const priority = input.priority ?? 'medium';
  assert(priority in PRIORITY, 'اولویت نامعتبر است.');
  const projectId = await requireRef(d.projects, input.projectId, 'پروژه');
  let customerId = await requireRef(d.customers, input.customerId, 'مشتری');
  if (projectId && !customerId) customerId = (await d.projects.get(projectId))?.customerId ?? null;
  if (input.categoryId) {
    const c = await d.categories.get(input.categoryId);
    assert(c && c.kind === 'task', 'دسته تسک نامعتبر است.');
  }
  const est = input.estimateMinutes;
  assert(est == null || (Number.isInteger(est) && est >= 0 && est <= 100000), 'زمان تخمینی نامعتبر است.');
  return {
    title: requireText(input.title, 'عنوان تسک', 300),
    description: optText(input.description),
    projectId,
    customerId,
    categoryId: input.categoryId || null,
    ideaId: input.ideaId || null,
    dueDate: optDate(input.dueDate, 'تاریخ سررسید'),
    dueTime: optTime(input.dueTime),
    priority,
    status,
    estimateMinutes: est ?? null,
    notes: optText(input.notes),
  };
}

export async function createTask(input: TaskInput): Promise<Task> {
  const d = db();
  return d.transaction('rw', TASK_TABLES(), async () => {
    const data = await validateTask(input);
    const ts = now();
    const order = (await d.tasks.count()) + 1;
    const t: Task = {
      id: newId(),
      ...data,
      completedAt: data.status === 'done' ? ts : null,
      order,
      createdAt: ts,
      updatedAt: ts,
      deletedAt: null,
    };
    await d.tasks.add(t);
    if (t.projectId) {
      await logActivity({ entityType: 'task', entityId: t.id, action: 'created', message: `تسک «${t.title}» اضافه شد`, projectId: t.projectId, customerId: t.customerId });
    }
    return t;
  });
}

export async function updateTask(id: ID, input: TaskInput): Promise<void> {
  const d = db();
  await d.transaction('rw', TASK_TABLES(), async () => {
    const before = await d.tasks.get(id);
    assert(before && !before.deletedAt, 'تسک پیدا نشد.');
    const data = await validateTask(input);
    const completedAt = data.status === 'done' ? (before.completedAt ?? now()) : null;
    await d.tasks.update(id, { ...data, completedAt, updatedAt: now() });
    if (before.status !== 'done' && data.status === 'done' && data.projectId) {
      await logActivity({ entityType: 'task', entityId: id, action: 'completed', message: `تسک «${data.title}» انجام شد`, projectId: data.projectId, customerId: data.customerId });
    }
    if (before.dueDate !== data.dueDate) await syncRelativeReminders('task', id, data.dueDate);
  });
}

export async function setTaskStatus(id: ID, status: TaskStatus) {
  const d = db();
  await d.transaction('rw', [d.tasks, d.activity_log], async () => {
    const t = await d.tasks.get(id);
    assert(t && !t.deletedAt, 'تسک پیدا نشد.');
    if (t.status === status) return;
    await d.tasks.update(id, { status, completedAt: status === 'done' ? now() : null, updatedAt: now() });
    if (status === 'done' && t.projectId) {
      await logActivity({ entityType: 'task', entityId: id, action: 'completed', message: `تسک «${t.title}» انجام شد`, projectId: t.projectId, customerId: t.customerId });
    }
  });
}

export async function setTaskPriority(id: ID, priority: Priority) {
  await db().tasks.update(id, { priority, updatedAt: now() });
}

/** Snooze = move the due date forward (default: to tomorrow). */
export async function snoozeTask(id: ID, days = 1) {
  const d = db();
  await d.transaction('rw', [d.tasks, d.reminders], async () => {
    const t = await d.tasks.get(id);
    assert(t, 'تسک پیدا نشد.');
    const today = todayISO();
    const base = t.dueDate && t.dueDate > today ? t.dueDate : today;
    const dueDate = addDays(base, days);
    await d.tasks.update(id, { dueDate, updatedAt: now() });
    await syncRelativeReminders('task', id, dueDate);
  });
}

export async function moveTask(id: ID, status: TaskStatus, order?: number) {
  const d = db();
  await d.transaction('rw', [d.tasks, d.activity_log], async () => {
    const t = await d.tasks.get(id);
    assert(t, 'تسک پیدا نشد.');
    const patch: Partial<Task> = { status, updatedAt: now() };
    if (order != null) patch.order = order;
    if (status !== t.status) patch.completedAt = status === 'done' ? now() : null;
    await d.tasks.update(id, patch);
    if (status === 'done' && t.status !== 'done' && t.projectId) {
      await logActivity({ entityType: 'task', entityId: id, action: 'completed', message: `تسک «${t.title}» انجام شد`, projectId: t.projectId, customerId: t.customerId });
    }
  });
}
