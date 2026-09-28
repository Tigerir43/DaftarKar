import { Outlet } from 'react-router';
import { Plus, Wallet } from 'lucide-react';
import { PageHeader, SubNav } from '@/components/ui/Page';
import { Button } from '@/components/ui/Button';
import { openForm } from '@/store/ui';

export default function FinanceLayout() {
  return (
    <div>
      <PageHeader
        title="امور مالی"
        description="حساب‌ها، درآمد و هزینه، مطالبات، بدهی‌ها و اقساط"
        icon={<Wallet />}
        actions={
          <>
            <Button icon={<Plus className="size-4" />} onClick={() => openForm({ type: 'transaction', txType: 'expense' })}>
              ثبت هزینه
            </Button>
            <Button variant="primary" icon={<Plus className="size-4" />} onClick={() => openForm({ type: 'transaction', txType: 'income' })}>
              ثبت درآمد
            </Button>
          </>
        }
      />
      <SubNav
        items={[
          { to: '/finance', label: 'نمای کلی', end: true },
          { to: '/finance/transactions', label: 'تراکنش‌ها' },
          { to: '/finance/accounts', label: 'حساب‌ها' },
          { to: '/finance/income', label: 'درآمدها' },
          { to: '/finance/expenses', label: 'هزینه‌ها' },
          { to: '/finance/receivables', label: 'مطالبات' },
          { to: '/finance/payables', label: 'بدهی‌ها' },
          { to: '/finance/installments', label: 'اقساط' },
        ]}
      />
      <Outlet />
    </div>
  );
}
