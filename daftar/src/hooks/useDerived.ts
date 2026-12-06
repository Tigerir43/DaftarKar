import { useShallow } from 'zustand/react/shallow';
import { useData, useSettings } from '@/store/data';
import { computeAttention } from '@/domain/attention';
import { accountBalances } from '@/domain/finance';
import { obligationTotals } from '@/domain/obligations';
import { paidByInstallment, paidByObligation } from '@/domain/obligations';
import { liveFollowUps, reminderLinkGuard } from '@/domain/links';
import { memoizeLast } from '@/lib/memo';
import { useToday } from './useToday';

/**
 * Derived data shared by many components (sidebar badges, top bar, dashboard, notifications…).
 * Each computation is memoised on the identity of its inputs at module level, so it runs once
 * per data change no matter how many mounted components ask for it.
 */
const attentionMemo = memoizeLast(computeAttention);
const balancesMemo = memoizeLast(accountBalances);
const paidObMemo = memoizeLast(paidByObligation);
const paidInstMemo = memoizeLast(paidByInstallment);
const totalsMemo = memoizeLast(obligationTotals);
const guardMemo = memoizeLast(reminderLinkGuard);
const liveFuMemo = memoizeLast(liveFollowUps);

const LINK_SELECTOR = (x: ReturnType<typeof useData.getState>) => ({
  tasks: x.tasks,
  projects: x.projects,
  obligations: x.obligations,
  installment_plans: x.installment_plans,
  installments: x.installments,
  transactions: x.transactions,
  follow_ups: x.follow_ups,
  customers: x.customers,
  leads: x.leads,
  growth_activities: x.growth_activities,
  reminders: x.reminders,
});

function useLinkData() {
  return useData(useShallow(LINK_SELECTOR));
}

const attentionInputMemo = memoizeLast((links: LinkArrays, settings: ReturnType<typeof useSettings>) => ({ ...links, settings }));

/** Everything the attention list and the notification plan are derived from (stable identity between data changes). */
export function useAttentionInput() {
  const settings = useSettings();
  return attentionInputMemo(stableLinks(useLinkData()), settings);
}

export function useAttention() {
  const today = useToday();
  return attentionMemo(useAttentionInput(), today);
}

type LinkArrays = ReturnType<typeof LINK_SELECTOR>;

/** The same arrays always map to the same object, so downstream memoisation can compare by reference. */
const linksMemo = memoizeLast(
  (
    tasks: unknown,
    projects: unknown,
    obligations: unknown,
    plans: unknown,
    installments: unknown,
    transactions: unknown,
    followUps: unknown,
    customers: unknown,
    leads: unknown,
    growth: unknown,
    reminders: unknown,
  ) =>
    ({
      tasks,
      projects,
      obligations,
      installment_plans: plans,
      installments,
      transactions,
      follow_ups: followUps,
      customers,
      leads,
      growth_activities: growth,
      reminders,
    }) as ReturnType<typeof LINK_SELECTOR>,
);
function stableLinks(s: ReturnType<typeof LINK_SELECTOR>) {
  return linksMemo(s.tasks, s.projects, s.obligations, s.installment_plans, s.installments, s.transactions, s.follow_ups, s.customers, s.leads, s.growth_activities, s.reminders);
}

/** Predicate: is a reminder's linked entity still open (not done / paid / cancelled / deleted)? */
export function useReminderGuard() {
  const today = useToday();
  return guardMemo(stableLinks(useLinkData()), today);
}

/** Active follow-ups whose customer / lead still exists. */
export function useLiveFollowUps() {
  const d = useData(useShallow((x) => ({ follow_ups: x.follow_ups, customers: x.customers, leads: x.leads })));
  return liveFuMemo(d.follow_ups, d.customers, d.leads);
}

export function useBalances() {
  const accounts = useData((s) => s.accounts);
  const txs = useData((s) => s.transactions);
  return balancesMemo(accounts, txs);
}

export function usePaidMaps() {
  const txs = useData((s) => s.transactions);
  return { obligations: paidObMemo(txs), installments: paidInstMemo(txs) };
}

/** Outstanding receivables / payables (open obligations + remaining installments) — one definition for every screen. */
export function useObligationTotals() {
  const today = useToday();
  const d = useData(useShallow((x) => ({ obligations: x.obligations, plans: x.installment_plans, installments: x.installments, txs: x.transactions })));
  return totalsMemo(d.obligations, d.plans, d.installments, d.txs, today);
}

const badgesMemo = memoizeLast((items: ReturnType<typeof computeAttention>) => {
  const c = { tasks: 0, followups: 0, reminders: 0, growth: 0 };
  for (const i of items) {
    if (i.severity === 'soon') continue;
    if (i.category === 'task_overdue' || i.category === 'task_today') c.tasks++;
    else if (i.category === 'customer_followup' || i.category === 'lead_followup') c.followups++;
    else if (i.category === 'reminder') c.reminders++;
    else if (i.category === 'growth_due') c.growth++;
  }
  return c;
});

export function useNavBadges() {
  return badgesMemo(useAttention());
}
