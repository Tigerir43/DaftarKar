import type { TablesState } from '@/store/data';
import { formatJalali } from '@/lib/dates';
import { formatMoney } from '@/lib/money';
import { matchesQuery, normalizeText } from '@/lib/text';
import { TX_TYPE } from './labels';

export type SearchGroup =
  | 'customers'
  | 'leads'
  | 'projects'
  | 'tasks'
  | 'transactions'
  | 'ideas'
  | 'ai_tools'
  | 'notes'
  | 'reminders';

export const SEARCH_GROUP_LABEL: Record<SearchGroup, string> = {
  customers: 'مشتریان',
  leads: 'سرنخ‌ها',
  projects: 'پروژه‌ها',
  tasks: 'تسک‌ها',
  transactions: 'تراکنش‌ها',
  ideas: 'ایده‌ها',
  ai_tools: 'ابزارهای هوش مصنوعی',
  notes: 'یادداشت‌ها',
  reminders: 'یادآوری‌ها',
};

export interface SearchResult {
  group: SearchGroup;
  id: string;
  title: string;
  subtitle: string;
}

type Data = Pick<
  TablesState,
  'customers' | 'leads' | 'projects' | 'tasks' | 'transactions' | 'ideas' | 'ai_tools' | 'notes' | 'reminders' | 'categories' | 'accounts'
>;

/** Global search across entities, grouped by type. Persian text is normalised (ی/ي، ک/ك، digits…). */
export function globalSearch(data: Data, query: string, perGroup = 6): Record<SearchGroup, SearchResult[]> {
  const out: Record<SearchGroup, SearchResult[]> = {
    customers: [],
    leads: [],
    projects: [],
    tasks: [],
    transactions: [],
    ideas: [],
    ai_tools: [],
    notes: [],
    reminders: [],
  };
  if (!normalizeText(query)) return out;
  const cust = new Map(data.customers.map((c) => [c.id, c]));
  const proj = new Map(data.projects.map((p) => [p.id, p]));
  const cat = new Map(data.categories.map((c) => [c.id, c]));
  const push = (g: SearchGroup, r: Omit<SearchResult, 'group'>) => {
    if (out[g].length < perGroup) out[g].push({ group: g, ...r });
  };

  for (const c of data.customers) {
    if (c.deletedAt) continue;
    if (matchesQuery(query, c.fullName, c.businessName, c.mobile, c.phone2, c.city, c.email, c.instagram, c.notes))
      push('customers', { id: c.id, title: c.fullName, subtitle: [c.businessName, c.mobile].filter(Boolean).join(' • ') });
  }
  for (const l of data.leads) {
    if (l.deletedAt) continue;
    if (matchesQuery(query, l.name, l.phone, l.business, l.requestedService, l.notes))
      push('leads', { id: l.id, title: l.name, subtitle: [l.requestedService, l.phone].filter(Boolean).join(' • ') });
  }
  for (const p of data.projects) {
    if (p.deletedAt) continue;
    const customer = p.customerId ? cust.get(p.customerId)?.fullName : '';
    if (matchesQuery(query, p.name, p.description, p.notes, customer))
      push('projects', { id: p.id, title: p.name, subtitle: customer || 'بدون مشتری' });
  }
  for (const t of data.tasks) {
    if (t.deletedAt) continue;
    const project = t.projectId ? proj.get(t.projectId)?.name : '';
    const customer = t.customerId ? cust.get(t.customerId)?.fullName : '';
    if (matchesQuery(query, t.title, t.description, t.notes, project, customer))
      push('tasks', { id: t.id, title: t.title, subtitle: [project, t.dueDate ? formatJalali(t.dueDate) : ''].filter(Boolean).join(' • ') });
  }
  const txs = [...data.transactions].filter((t) => !t.deletedAt).sort((a, b) => (a.date < b.date ? 1 : -1));
  for (const t of txs) {
    const customer = t.customerId ? cust.get(t.customerId)?.fullName : '';
    const project = t.projectId ? proj.get(t.projectId)?.name : '';
    const category = t.categoryId ? cat.get(t.categoryId)?.name : '';
    if (matchesQuery(query, t.description, t.counterparty, t.referenceNumber, t.notes, customer, project, category, String(t.amount)))
      push('transactions', {
        id: t.id,
        title: t.description || category || TX_TYPE[t.type].label,
        subtitle: `${TX_TYPE[t.type].label} • ${formatMoney(t.amount)} • ${formatJalali(t.date)}`,
      });
  }
  for (const i of data.ideas) {
    if (i.deletedAt) continue;
    if (matchesQuery(query, i.title, i.description, i.notes, i.links))
      push('ideas', { id: i.id, title: i.title, subtitle: i.description.slice(0, 80) });
  }
  for (const a of data.ai_tools) {
    if (a.deletedAt) continue;
    const category = a.categoryId ? cat.get(a.categoryId)?.name : '';
    if (matchesQuery(query, a.name, a.description, a.whatItDoes, a.notes, a.tags, category, a.url))
      push('ai_tools', { id: a.id, title: a.name, subtitle: [category, a.whatItDoes || a.description].filter(Boolean).join(' • ').slice(0, 90) });
  }
  for (const n of data.notes) {
    if (n.deletedAt) continue;
    if (matchesQuery(query, n.title, n.content, n.tags))
      push('notes', { id: n.id, title: n.title || 'یادداشت بدون عنوان', subtitle: n.content.slice(0, 80) });
  }
  for (const r of data.reminders) {
    if (r.deletedAt) continue;
    if (matchesQuery(query, r.title, r.notes))
      push('reminders', { id: r.id, title: r.title, subtitle: formatJalali(r.date) });
  }
  return out;
}
