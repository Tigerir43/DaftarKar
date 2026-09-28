import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '@/lib/cn';
import { faDigits } from '@/lib/digits';

export interface Column<T> {
  key: string;
  header: ReactNode;
  cell: (row: T) => ReactNode;
  sortValue?: (row: T) => string | number | null;
  className?: string;
  headClassName?: string;
}

interface Props<T> {
  rows: T[];
  columns: Column<T>[];
  rowKey: (row: T) => string;
  mobileCard: (row: T) => ReactNode;
  onRowClick?: (row: T) => void;
  initialSort?: { key: string; dir: 'asc' | 'desc' };
  pageSize?: number;
  empty?: ReactNode;
  rowClassName?: (row: T) => string | undefined;
  caption?: string;
}

/** Sortable, paginated table on desktop; tappable cards on phones. */
export function DataTable<T>({ rows, columns, rowKey, mobileCard, onRowClick, initialSort, pageSize = 25, empty, rowClassName, caption }: Props<T>) {
  const [sort, setSort] = useState(initialSort);
  const [page, setPage] = useState(0);
  const sorted = useMemo(() => {
    if (!sort) return rows;
    const col = columns.find((c) => c.key === sort.key);
    if (!col?.sortValue) return rows;
    const dir = sort.dir === 'asc' ? 1 : -1;
    return [...rows].sort((a, b) => {
      const av = col.sortValue!(a);
      const bv = col.sortValue!(b);
      if (av == null && bv == null) return 0;
      if (av == null) return 1;
      if (bv == null) return -1;
      if (typeof av === 'number' && typeof bv === 'number') return (av - bv) * dir;
      return String(av).localeCompare(String(bv), 'fa') * dir;
    });
  }, [rows, sort, columns]);
  const pages = Math.max(1, Math.ceil(sorted.length / pageSize));
  useEffect(() => {
    if (page >= pages) setPage(0);
  }, [pages, page]);
  const visible = sorted.slice(page * pageSize, page * pageSize + pageSize);

  if (rows.length === 0) return <>{empty}</>;

  return (
    <div>
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full text-sm">
          {caption && <caption className="sr-only">{caption}</caption>}
          <thead>
            <tr className="border-b border-line text-xs text-fg-subtle">
              {columns.map((c) => {
                const active = sort?.key === c.key;
                return (
                  <th key={c.key} scope="col" className={cn('px-4 py-3 text-start font-medium whitespace-nowrap', c.headClassName)} aria-sort={active ? (sort!.dir === 'asc' ? 'ascending' : 'descending') : undefined}>
                    {c.sortValue ? (
                      <button
                        type="button"
                        className="inline-flex items-center gap-1 hover:text-fg"
                        onClick={() => setSort(active ? { key: c.key, dir: sort!.dir === 'asc' ? 'desc' : 'asc' } : { key: c.key, dir: 'desc' })}
                      >
                        {c.header}
                        {active && (sort!.dir === 'asc' ? <ArrowUp className="size-3" /> : <ArrowDown className="size-3" />)}
                      </button>
                    ) : (
                      c.header
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {visible.map((r) => (
              <tr
                key={rowKey(r)}
                onClick={onRowClick ? () => onRowClick(r) : undefined}
                // keyboard access: focusable, Enter / Space open the row (ignored when a control inside has focus)
                tabIndex={onRowClick ? 0 : undefined}
                onKeyDown={
                  onRowClick
                    ? (e) => {
                        if (e.target !== e.currentTarget) return;
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          onRowClick(r);
                        }
                      }
                    : undefined
                }
                className={cn('border-b border-line/70 last:border-0', onRowClick && 'cursor-pointer hover:bg-surface-2/60 focus-visible:bg-surface-2', rowClassName?.(r))}
              >
                {columns.map((c) => (
                  <td key={c.key} className={cn('px-4 py-3 align-middle', c.className)}>
                    {c.cell(r)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ul className="divide-y divide-line md:hidden">
        {visible.map((r) => (
          <li key={rowKey(r)} className={cn(rowClassName?.(r))}>
            {onRowClick ? (
              <button type="button" onClick={() => onRowClick(r)} className="block w-full px-4 py-3 text-start active:bg-surface-2">
                {mobileCard(r)}
              </button>
            ) : (
              <div className="px-4 py-3">{mobileCard(r)}</div>
            )}
          </li>
        ))}
      </ul>
      {pages > 1 && <Pagination page={page} pages={pages} total={sorted.length} onChange={setPage} />}
    </div>
  );
}

export function Pagination({ page, pages, total, onChange }: { page: number; pages: number; total: number; onChange: (p: number) => void }) {
  return (
    <nav aria-label="صفحه‌بندی" className="flex items-center justify-between gap-2 border-t border-line px-4 py-3 text-sm">
      <span className="text-fg-subtle">
        {faDigits(total)} مورد · صفحه {faDigits(page + 1)} از {faDigits(pages)}
      </span>
      <div className="flex gap-1">
        <button type="button" disabled={page === 0} onClick={() => onChange(page - 1)} className="grid size-8 place-items-center rounded-lg border border-line disabled:opacity-40 hover:bg-surface-2" aria-label="صفحه قبل">
          <ChevronRight className="size-4" />
        </button>
        <button type="button" disabled={page >= pages - 1} onClick={() => onChange(page + 1)} className="grid size-8 place-items-center rounded-lg border border-line disabled:opacity-40 hover:bg-surface-2" aria-label="صفحه بعد">
          <ChevronLeft className="size-4" />
        </button>
      </div>
    </nav>
  );
}
