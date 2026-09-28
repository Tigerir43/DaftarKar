import { useMemo } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useData, useSettings } from '@/store/data';
import { computeAttention } from '@/domain/attention';
import { accountBalances } from '@/domain/finance';
import { paidByInstallment, paidByObligation } from '@/domain/obligations';
import { useToday } from './useToday';

export function useAttention() {
  const today = useToday();
  const settings = useSettings();
  const s = useData(
    useShallow((x) => ({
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
    })),
  );
  return useMemo(
    () =>
      computeAttention(
        {
          settings,
          tasks: s.tasks,
          projects: s.projects,
          obligations: s.obligations,
          installment_plans: s.installment_plans,
          installments: s.installments,
          transactions: s.transactions,
          follow_ups: s.follow_ups,
          customers: s.customers,
          leads: s.leads,
          growth_activities: s.growth_activities,
          reminders: s.reminders,
        },
        today,
      ),
    [settings, s.tasks, s.projects, s.obligations, s.installment_plans, s.installments, s.transactions, s.follow_ups, s.customers, s.leads, s.growth_activities, s.reminders, today],
  );
}

export function useBalances() {
  const accounts = useData((s) => s.accounts);
  const txs = useData((s) => s.transactions);
  return useMemo(() => accountBalances(accounts, txs), [accounts, txs]);
}

export function usePaidMaps() {
  const txs = useData((s) => s.transactions);
  return useMemo(() => ({ obligations: paidByObligation(txs), installments: paidByInstallment(txs) }), [txs]);
}

export function useNavBadges() {
  const items = useAttention();
  return useMemo(() => {
    const c = { tasks: 0, followups: 0, reminders: 0, growth: 0 };
    for (const i of items) {
      if (i.severity === 'soon') continue;
      if (i.category === 'task_overdue' || i.category === 'task_today') c.tasks++;
      else if (i.category === 'customer_followup' || i.category === 'lead_followup') c.followups++;
      else if (i.category === 'reminder') c.reminders++;
      else if (i.category === 'growth_due') c.growth++;
    }
    return c;
  }, [items]);
}
