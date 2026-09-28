import { Link } from 'react-router';
import { Compass } from 'lucide-react';
import { EmptyState } from '@/components/ui/States';

export default function NotFound() {
  return (
    <>
    <h1 className="sr-only">صفحه پیدا نشد</h1>
    <EmptyState
      icon={<Compass className="size-7" />}
      title="صفحه پیدا نشد"
      description="آدرسی که وارد کرده‌اید وجود ندارد یا جابه‌جا شده است."
      action={
        <Link to="/dashboard" className="inline-flex h-10 items-center rounded-xl bg-primary px-4 text-sm font-medium text-on-primary">
          بازگشت به داشبورد
        </Link>
      }
    />
    </>
  );
}
