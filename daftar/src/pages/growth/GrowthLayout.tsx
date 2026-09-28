import { Outlet } from 'react-router';
import { Plus, Rocket, Target } from 'lucide-react';
import { PageHeader, SubNav } from '@/components/ui/Page';
import { Button } from '@/components/ui/Button';
import { openForm } from '@/store/ui';

export default function GrowthLayout() {
  return (
    <div>
      <PageHeader
        title="رشد کسب‌وکار"
        description="کارهای تکراری که کسب‌وکارتان را جلو می‌برند — با یک کلیک ثبت کنید"
        icon={<Rocket />}
        actions={
          <>
            <Button icon={<Target className="size-4" />} onClick={() => openForm({ type: 'growth_goal' })}>
              هدف جدید
            </Button>
            <Button variant="primary" icon={<Plus className="size-4" />} onClick={() => openForm({ type: 'growth_activity' })}>
              فعالیت جدید
            </Button>
          </>
        }
      />
      <SubNav
        items={[
          { to: '/growth', label: 'داشبورد رشد', end: true },
          { to: '/growth/activities', label: 'فعالیت‌های تکراری' },
          { to: '/growth/history', label: 'تاریخچه' },
        ]}
      />
      <Outlet />
    </div>
  );
}
