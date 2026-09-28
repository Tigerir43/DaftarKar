/**
 * Relationship guards shared by every screen that surfaces reminders or follow-ups.
 *
 * A reminder attached to an entity is only meaningful while that entity is still "open":
 * a task that is done, a project that is completed, a receivable that is fully paid, an
 * installment plan with nothing left to pay, or anything in the recycle bin must not keep
 * producing reminders. Rather than mutating reminders when an entity changes (which would
 * lose them if the entity is reopened or restored), the check is derived from current data.
 */
import type {
  Customer,
  FollowUp,
  GrowthActivity,
  Installment,
  InstallmentPlan,
  Lead,
  Obligation,
  Project,
  Reminder,
  Task,
  Transaction,
} from '@/db/types';
import { isFollowUpActive } from './crm';
import { isActivityLive } from './growth';
import { obligationSummary, paidByInstallment, paidByObligation } from './obligations';
import { isProjectOpen } from './projects';
import { isTaskOpen } from './tasks';

export interface LinkData {
  tasks: Task[];
  projects: Project[];
  obligations: Obligation[];
  installment_plans: InstallmentPlan[];
  installments: Installment[];
  transactions: Transaction[];
  follow_ups: FollowUp[];
  customers: Customer[];
  leads: Lead[];
  growth_activities: GrowthActivity[];
}

const byId = <T extends { id: string }>(rows: T[]) => new Map(rows.map((r) => [r.id, r]));

/** Returns a predicate telling whether a reminder's linked entity is still open. Build once, reuse per render. */
export function reminderLinkGuard(d: LinkData, today: string): (r: Reminder) => boolean {
  const tasks = byId(d.tasks);
  const projects = byId(d.projects);
  const obligations = byId(d.obligations);
  const plans = byId(d.installment_plans);
  const followUps = byId(d.follow_ups);
  const customers = byId(d.customers);
  const leads = byId(d.leads);
  const growth = byId(d.growth_activities);
  let paidOb: Map<string, number> | null = null;
  let openPlans: Set<string> | null = null;
  const plansWithOpenInstallments = () => {
    if (!openPlans) {
      const paid = paidByInstallment(d.transactions);
      openPlans = new Set(d.installments.filter((i) => (paid.get(i.id) ?? 0) < i.amount).map((i) => i.planId));
    }
    return openPlans;
  };
  return (r) => {
    if (r.entityType === 'generic' || !r.entityId) return true;
    const id = r.entityId;
    switch (r.entityType) {
      case 'task': {
        const t = tasks.get(id);
        return !!t && isTaskOpen(t);
      }
      case 'project': {
        const p = projects.get(id);
        return !!p && isProjectOpen(p);
      }
      case 'obligation': {
        const o = obligations.get(id);
        if (!o || o.deletedAt || o.cancelledAt) return false;
        paidOb ??= paidByObligation(d.transactions);
        return obligationSummary(o, paidOb.get(id) ?? 0, today).remaining > 0;
      }
      case 'installment_plan': {
        const p = plans.get(id);
        return !!p && !p.deletedAt && !p.cancelledAt && plansWithOpenInstallments().has(id);
      }
      case 'follow_up': {
        const f = followUps.get(id);
        return !!f && isFollowUpActive(f) && isFollowUpTargetAlive(f, customers, leads);
      }
      case 'customer': {
        const c = customers.get(id);
        return !!c && !c.deletedAt;
      }
      case 'lead': {
        const l = leads.get(id);
        return !!l && !l.deletedAt;
      }
      case 'growth': {
        const a = growth.get(id);
        return !!a && isActivityLive(a);
      }
      default:
        return true;
    }
  };
}

/** A follow-up is only actionable while its customer / lead exists and is not in the recycle bin. */
export function isFollowUpTargetAlive(f: FollowUp, customers: Map<string, Customer>, leads: Map<string, Lead>): boolean {
  if (f.customerId) {
    const c = customers.get(f.customerId);
    return !!c && !c.deletedAt;
  }
  if (f.leadId) {
    const l = leads.get(f.leadId);
    return !!l && !l.deletedAt;
  }
  return false;
}

/** Active follow-ups whose target still exists. */
export function liveFollowUps(followUps: FollowUp[], customers: Customer[], leads: Lead[]): FollowUp[] {
  const c = byId(customers);
  const l = byId(leads);
  return followUps.filter((f) => isFollowUpActive(f) && isFollowUpTargetAlive(f, c, l));
}
