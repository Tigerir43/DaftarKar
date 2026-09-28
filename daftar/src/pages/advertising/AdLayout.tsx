import { Outlet } from 'react-router';
import { Megaphone, Plus, Receipt } from 'lucide-react';
import { PageHeader, SubNav } from '@/components/ui/Page';
import { Button } from '@/components/ui/Button';
import { openForm } from '@/store/ui';
import { useSettings } from '@/store/data';

export default function AdLayout() {
  const settings = useSettings();
  return (
    <div>
      <PageHeader
        title="تبلیغات"
        description="کمپین‌ها، کانال‌ها، هزینه تبلیغات و نتایج واقعی"
        icon={<Megaphone />}
        actions={
          <>
            <Button icon={<Receipt className="size-4" />} onClick={() => openForm({ type: 'transaction', txType: 'expense', initial: { categoryId: settings.advertisingCategoryId } })}>
              ثبت هزینه تبلیغات
            </Button>
            <Button variant="primary" icon={<Plus className="size-4" />} onClick={() => openForm({ type: 'campaign' })}>
              کمپین جدید
            </Button>
          </>
        }
      />
      <SubNav
        items={[
          { to: '/advertising', label: 'نمای کلی', end: true },
          { to: '/advertising/campaigns', label: 'کمپین‌ها' },
          { to: '/advertising/channels', label: 'کانال‌ها' },
        ]}
      />
      <Outlet />
    </div>
  );
}
