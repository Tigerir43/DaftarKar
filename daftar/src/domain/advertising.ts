import type { AdChannel, AppSettings, Campaign, Customer, Lead, Transaction } from '@/db/types';
import { inRange, type DateRange } from '@/lib/dates';

/** Advertising spend = expenses linked to a campaign, plus expenses in the configured advertising category. */
export function isAdExpense(t: Transaction, settings: Pick<AppSettings, 'advertisingCategoryId'>): boolean {
  return (
    !t.deletedAt &&
    t.type === 'expense' &&
    (!!t.campaignId || (!!settings.advertisingCategoryId && t.categoryId === settings.advertisingCategoryId))
  );
}

export function adSpend(txs: Transaction[], settings: Pick<AppSettings, 'advertisingCategoryId'>, range?: DateRange): number {
  let total = 0;
  for (const t of txs) if (isAdExpense(t, settings) && (!range || inRange(t.date, range))) total += t.amount;
  return total;
}

export interface MarketingMetrics {
  spend: number;
  leads: number;
  customers: number;
  revenue: number;
  /** null = not computable (no leads) — never invented */
  costPerLead: number | null;
  costPerCustomer: number | null;
  /** null = not computable (no spend) */
  roas: number | null;
}

function finish(spend: number, leads: number, customers: number, revenue: number): MarketingMetrics {
  return {
    spend,
    leads,
    customers,
    revenue,
    costPerLead: leads > 0 && spend > 0 ? Math.round(spend / leads) : null,
    costPerCustomer: customers > 0 && spend > 0 ? Math.round(spend / customers) : null,
    roas: spend > 0 ? revenue / spend : null,
  };
}

const dateOf = (iso: string) => iso.slice(0, 10);

export function campaignMetrics(
  campaign: Campaign,
  txs: Transaction[],
  leads: Lead[],
  customers: Customer[],
  range?: DateRange,
): MarketingMetrics {
  const within = (d: string) => !range || inRange(d, range);
  const spend = txs
    .filter((t) => !t.deletedAt && t.type === 'expense' && t.campaignId === campaign.id && within(t.date))
    .reduce((s, t) => s + t.amount, 0);
  const campLeads = leads.filter((l) => !l.deletedAt && l.campaignId === campaign.id && within(l.initialContactDate));
  const campCustomers = customers.filter((c) => !c.deletedAt && c.campaignId === campaign.id && within(dateOf(c.createdAt)));
  const ids = new Set(customers.filter((c) => c.campaignId === campaign.id).map((c) => c.id));
  const revenue = txs
    .filter(
      (t) =>
        !t.deletedAt &&
        t.type === 'income' &&
        within(t.date) &&
        (t.campaignId === campaign.id || (!!t.customerId && ids.has(t.customerId))),
    )
    .reduce((s, t) => s + t.amount, 0);
  return finish(spend, campLeads.length, campCustomers.length, revenue);
}

export function channelMetrics(
  channel: AdChannel,
  campaigns: Campaign[],
  txs: Transaction[],
  leads: Lead[],
  customers: Customer[],
  range?: DateRange,
): MarketingMetrics {
  const within = (d: string) => !range || inRange(d, range);
  const campIds = new Set(campaigns.filter((c) => c.channelId === channel.id).map((c) => c.id));
  const spend = txs
    .filter((t) => !t.deletedAt && t.type === 'expense' && !!t.campaignId && campIds.has(t.campaignId) && within(t.date))
    .reduce((s, t) => s + t.amount, 0);
  const chLeads = leads.filter((l) => !l.deletedAt && l.sourceChannelId === channel.id && within(l.initialContactDate));
  const chCustomers = customers.filter((c) => !c.deletedAt && c.sourceChannelId === channel.id && within(dateOf(c.createdAt)));
  const custIds = new Set(customers.filter((c) => c.sourceChannelId === channel.id).map((c) => c.id));
  const revenue = txs
    .filter((t) => !t.deletedAt && t.type === 'income' && !!t.customerId && custIds.has(t.customerId) && within(t.date))
    .reduce((s, t) => s + t.amount, 0);
  return finish(spend, chLeads.length, chCustomers.length, revenue);
}
