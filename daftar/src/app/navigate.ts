import { openForm } from '@/store/ui';
import type { TargetType } from '@/domain/attention';
import type { SearchGroup } from '@/domain/search';
import { getData } from '@/store/data';

type NavFn = (to: string) => void;
let navFn: NavFn = (to) => window.history.pushState({}, '', to);

/** Registered by the app shell so non-component code (search, notifications, calendar) can navigate. */
export function registerNavigate(fn: NavFn) {
  navFn = fn;
}

export function go(to: string) {
  navFn(to);
}

/** Opens the most relevant screen for an entity: detail page when one exists, otherwise its form. */
export function openEntity(type: TargetType | SearchGroup | 'customer' | 'lead' | 'transaction' | 'idea' | 'note' | 'ai_tool', id: string) {
  switch (type) {
    case 'project':
    case 'projects':
      return go(`/projects/${id}`);
    case 'customer':
    case 'customers':
      return go(`/customers/${id}`);
    case 'lead':
    case 'leads':
      return go(`/leads/${id}`);
    case 'task':
    case 'tasks':
      return openForm({ type: 'task', id });
    case 'transaction':
    case 'transactions':
      return openForm({ type: 'transaction', id });
    case 'obligation':
      return openForm({ type: 'obligation_view', id });
    case 'installment_plan':
      return openForm({ type: 'installment_plan_view', id });
    case 'follow_up': {
      const f = getData().follow_ups.find((x) => x.id === id);
      if (f?.customerId) return go(`/customers/${f.customerId}`);
      if (f?.leadId) return go(`/leads/${f.leadId}`);
      return go('/follow-ups');
    }
    case 'growth':
      return go('/growth/activities');
    case 'reminder':
    case 'reminders':
      return openForm({ type: 'reminder', id });
    case 'idea':
    case 'ideas':
      return openForm({ type: 'idea', id });
    case 'note':
    case 'notes':
      return openForm({ type: 'note', id });
    case 'ai_tool':
    case 'ai_tools':
      return openForm({ type: 'ai_tool', id });
  }
}
