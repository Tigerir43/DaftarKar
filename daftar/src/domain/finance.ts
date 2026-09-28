import type { Account, Category, Transaction, TransactionType } from '@/db/types';
import { inRange, type DateRange, type ISODate } from '@/lib/dates';

export const liveTx = (txs: Transaction[]) => txs.filter((t) => !t.deletedAt);

/**
 * Current balance of each account = opening balance + income − expense − transfers out + transfers in.
 * Soft-deleted transactions are excluded. Transfers move money between accounts and never change the total.
 */
export function accountBalances(accounts: Account[], txs: Transaction[], upTo?: ISODate): Map<string, number> {
  const bal = new Map<string, number>();
  for (const a of accounts) bal.set(a.id, a.openingBalance);
  for (const t of txs) {
    if (t.deletedAt) continue;
    if (upTo && t.date > upTo) continue;
    if (t.type === 'income') bal.set(t.accountId, (bal.get(t.accountId) ?? 0) + t.amount);
    else if (t.type === 'expense') bal.set(t.accountId, (bal.get(t.accountId) ?? 0) - t.amount);
    else if (t.type === 'transfer') {
      bal.set(t.accountId, (bal.get(t.accountId) ?? 0) - t.amount);
      if (t.toAccountId) bal.set(t.toAccountId, (bal.get(t.toAccountId) ?? 0) + t.amount);
    }
  }
  return bal;
}

/** Total money across all accounts (inactive accounts still hold money, so they are included). */
export function totalBalance(accounts: Account[], txs: Transaction[], upTo?: ISODate): number {
  const bal = accountBalances(accounts, txs, upTo);
  let total = 0;
  for (const a of accounts) total += bal.get(a.id) ?? 0;
  return total;
}

export function sumTx(txs: Transaction[], type: TransactionType, range?: DateRange): number {
  let total = 0;
  for (const t of txs) {
    if (t.deletedAt || t.type !== type) continue;
    if (range && !inRange(t.date, range)) continue;
    total += t.amount;
  }
  return total;
}

export interface PeriodSummary {
  income: number;
  expense: number;
  net: number;
}

export function periodSummary(txs: Transaction[], range: DateRange): PeriodSummary {
  const income = sumTx(txs, 'income', range);
  const expense = sumTx(txs, 'expense', range);
  return { income, expense, net: income - expense };
}

export interface CategoryTotal {
  categoryId: string | null;
  name: string;
  color: string;
  amount: number;
  count: number;
}

export function categoryBreakdown(
  txs: Transaction[],
  type: 'income' | 'expense',
  categories: Map<string, Category>,
  range?: DateRange,
): CategoryTotal[] {
  const map = new Map<string, CategoryTotal>();
  for (const t of txs) {
    if (t.deletedAt || t.type !== type) continue;
    if (range && !inRange(t.date, range)) continue;
    const key = t.categoryId ?? '__none__';
    const cat = t.categoryId ? categories.get(t.categoryId) : undefined;
    const cur = map.get(key) ?? {
      categoryId: t.categoryId,
      name: cat?.name ?? 'بدون دسته',
      color: cat?.color ?? '#94a3b8',
      amount: 0,
      count: 0,
    };
    cur.amount += t.amount;
    cur.count += 1;
    map.set(key, cur);
  }
  return [...map.values()].sort((a, b) => b.amount - a.amount);
}

/** Signed effect of a transaction on total money (transfers are neutral). */
export function netEffect(t: Transaction): number {
  if (t.type === 'income') return t.amount;
  if (t.type === 'expense') return -t.amount;
  return 0;
}
