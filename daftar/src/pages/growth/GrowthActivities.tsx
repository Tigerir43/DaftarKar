import { useMemo, useState } from 'react';
import { Plus, Rocket } from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { useData } from '@/store/data';
import { openForm } from '@/store/ui';
import { useToday } from '@/hooks/useToday';
import { matchesQuery } from '@/lib/text';
import { growthStats } from '@/domain/growth';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Select } from '@/components/ui/Field';
import { SearchInput } from '@/components/ui/SearchInput';
import { EmptyState } from '@/components/ui/States';
import { Segmented, Toolbar } from '@/components/ui/Page';
import { ActivityRow } from './shared';

export default function GrowthActivities() {
  const today = useToday();
  const d = useData(useShallow((s) => ({ activities: s.growth_activities, occurrences: s.growth_occurrences, categories: s.categories })));
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('');
  const [state, setState] = useState<'active' | 'inactive' | 'all'>('active');
  const catMap = useMemo(() => new Map(d.categories.map((c) => [c.id, c.name])), [d.categories]);
  const list = d.activities
    .filter((a) => !a.deletedAt && (state === 'all' || (state === 'active' ? a.isActive : !a.isActive)) && (!cat || a.categoryId === cat) && (!q || matchesQuery(q, a.title, a.description, a.notes)))
    .sort((a, b) => Number(b.isActive) - Number(a.isActive) || (a.nextDueDate < b.nextDueDate ? -1 : 1));
  return (
    <div>
      <Toolbar>
        <SearchInput value={q} onChange={setQ} className="w-full sm:w-60" />
        <div className="w-44">
          <Select aria-label="دسته" value={cat} placeholder="همه دسته‌ها" options={d.categories.filter((c) => c.kind === 'growth').map((c) => ({ value: c.id, label: c.name }))} onValueChange={setCat} />
        </div>
        <Segmented
          label="وضعیت"
          value={state}
          onChange={setState}
          options={[
            { value: 'active', label: 'فعال' },
            { value: 'inactive', label: 'غیرفعال' },
            { value: 'all', label: 'همه' },
          ]}
        />
        <Button variant="primary" className="ms-auto" icon={<Plus className="size-4" />} onClick={() => openForm({ type: 'growth_activity' })}>
          فعالیت جدید
        </Button>
      </Toolbar>
      <Card>
        {list.length === 0 ? (
          <EmptyState icon={<Rocket className="size-7" />} title="فعالیتی پیدا نشد" action={<Button variant="primary" icon={<Plus className="size-4" />} onClick={() => openForm({ type: 'growth_activity' })}>تعریف فعالیت</Button>} />
        ) : (
          <div className="divide-y divide-line">
            {list.map((a) => {
              const s = growthStats(d.occurrences.filter((o) => o.activityId === a.id));
              return <ActivityRow key={a.id} a={a} today={today} categoryName={catMap.get(a.categoryId ?? '')} stats={{ done: s.done, rate: s.completionRate }} />;
            })}
          </div>
        )}
      </Card>
      <p className="mt-3 text-xs leading-6 text-fg-subtle">با زدن دکمه تیک، نوبت فعلی در تاریخچه ثبت و نوبت بعدی بر اساس دوره تکرار ساخته می‌شود. اگر نوبت‌هایی جا مانده باشند، به‌عنوان «از دست رفته» ثبت می‌شوند تا نرخ انجام واقعی بماند.</p>
    </div>
  );
}
