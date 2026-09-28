import { Outlet, useOutletContext } from 'react-router';
import { ChartColumn, Printer } from 'lucide-react';
import { PageHeader, SubNav } from '@/components/ui/Page';
import { Button } from '@/components/ui/Button';
import { RangeFilter, useRange, type RangeValue } from '@/components/domain/RangeFilter';
import { useToday } from '@/hooks/useToday';
import { formatJalali, type DateRange } from '@/lib/dates';

interface Ctx {
  range: DateRange;
  value: RangeValue;
}

export function useReportRange() {
  return useOutletContext<Ctx>();
}

export default function ReportsLayout() {
  const today = useToday();
  const { value, setValue, range } = useRange(today, { preset: 'this_month' });
  const effective = range ?? { from: '2000-01-01', to: today };
  return (
    <div>
      <PageHeader
        title="گزارش‌ها"
        description={`بازه: ${formatJalali(effective.from)} تا ${formatJalali(effective.to)}`}
        icon={<ChartColumn />}
        actions={
          <>
            <RangeFilter value={value} onChange={setValue} />
            <Button className="no-print" icon={<Printer className="size-4" />} onClick={() => window.print()}>
              چاپ
            </Button>
          </>
        }
      />
      <SubNav
        items={[
          { to: '/reports', label: 'خلاصه', end: true },
          { to: '/reports/financial', label: 'مالی' },
          { to: '/reports/customers', label: 'مشتریان' },
          { to: '/reports/projects', label: 'پروژه‌ها' },
          { to: '/reports/marketing', label: 'بازاریابی' },
          { to: '/reports/growth', label: 'رشد' },
        ]}
      />
      <Outlet context={{ range: effective, value } satisfies Ctx} />
    </div>
  );
}
