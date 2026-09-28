import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import { toast } from 'sonner';
import { FolderKanban, Lightbulb, Pencil, Plus, SquareCheckBig, Trash2 } from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { useData } from '@/store/data';
import { askConfirm, openForm } from '@/store/ui';
import { matchesQuery } from '@/lib/text';
import { faDigits } from '@/lib/digits';
import { formatJalali } from '@/lib/dates';
import { toUserMessage } from '@/lib/errors';
import { IDEA_STATUS, PRIORITY, PRIORITY_RANK, options } from '@/domain/labels';
import type { IdeaStatus } from '@/db/types';
import { convertIdeaToProject, convertIdeaToTask, createIdea, setIdeaStatus } from '@/services/content';
import { softDelete } from '@/services/trash';
import { useBusyAction } from '@/hooks/useBusyAction';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input, Select } from '@/components/ui/Field';
import { SearchInput } from '@/components/ui/SearchInput';
import { EmptyState } from '@/components/ui/States';
import { Badge, PriorityBadge, StatusBadge } from '@/components/ui/Badge';
import { Money } from '@/components/ui/Display';
import { Menu } from '@/components/ui/Menu';
import { PageHeader, Toolbar } from '@/components/ui/Page';

export default function Ideas() {
  const navigate = useNavigate();
  const d = useData(useShallow((s) => ({ ideas: s.ideas, categories: s.categories })));
  const [quick, setQuick] = useState('');
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('open');
  const [cat, setCat] = useState('');
  const [priority, setPriority] = useState('');
  const [sort, setSort] = useState('newest');
  const catMap = useMemo(() => new Map(d.categories.map((c) => [c.id, c.name])), [d.categories]);
  const list = useMemo(() => {
    const closed: IdeaStatus[] = ['completed', 'rejected', 'archived'];
    return d.ideas
      .filter((i) => !i.deletedAt)
      .filter((i) => (status === 'open' ? !closed.includes(i.status) : status === 'all' ? true : i.status === status))
      .filter((i) => (!cat || i.categoryId === cat) && (!priority || i.priority === priority) && (!q || matchesQuery(q, i.title, i.description, i.notes, i.links)))
      .sort((a, b) =>
        sort === 'priority' ? PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority] : sort === 'revenue' ? (b.potentialRevenue ?? 0) - (a.potentialRevenue ?? 0) : sort === 'planned' ? (a.plannedDate ?? '9999').localeCompare(b.plannedDate ?? '9999') : b.createdAt.localeCompare(a.createdAt),
      );
  }, [d.ideas, status, cat, priority, q, sort]);

  const quickAction = useBusyAction();
  const addQuick = () => {
    if (!quick.trim()) return;
    quickAction.run(async () => {
      await createIdea({ title: quick });
      setQuick('');
    }, 'ایده ثبت شد');
  };

  return (
    <div>
      <PageHeader title="ایده‌ها" description="هر ایده‌ای که به ذهنتان رسید را سریع ثبت کنید؛ بعداً کاملش کنید" icon={<Lightbulb />} actions={<Button variant="primary" icon={<Plus className="size-4" />} onClick={() => openForm({ type: 'idea' })}>ایده با جزئیات</Button>} />
      <Card className="mb-5 p-3">
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            addQuick();
          }}
        >
          <Input value={quick} onChange={(e) => setQuick(e.target.value)} placeholder="💡 ایده جدید… (Enter برای ثبت)" aria-label="عنوان ایده جدید" />
          <Button type="submit" variant="primary" disabled={!quick.trim()} loading={quickAction.busy} icon={<Plus className="size-4" />}>
            ثبت
          </Button>
        </form>
      </Card>
      <Toolbar>
        <SearchInput value={q} onChange={setQ} className="w-full sm:w-56" />
        <div className="w-40">
          <Select aria-label="وضعیت" value={status} options={[{ value: 'open', label: 'ایده‌های باز' }, { value: 'all', label: 'همه وضعیت‌ها' }, ...options(IDEA_STATUS)]} onValueChange={setStatus} />
        </div>
        <div className="w-36">
          <Select aria-label="دسته" value={cat} placeholder="همه دسته‌ها" options={d.categories.filter((c) => c.kind === 'idea').map((c) => ({ value: c.id, label: c.name }))} onValueChange={setCat} />
        </div>
        <div className="w-36">
          <Select aria-label="اولویت" value={priority} placeholder="همه اولویت‌ها" options={options(PRIORITY)} onValueChange={setPriority} />
        </div>
        <div className="w-40">
          <Select
            aria-label="مرتب‌سازی"
            value={sort}
            options={[
              { value: 'newest', label: 'جدیدترین' },
              { value: 'priority', label: 'اولویت' },
              { value: 'revenue', label: 'درآمد احتمالی' },
              { value: 'planned', label: 'تاریخ برنامه' },
            ]}
            onValueChange={setSort}
          />
        </div>
      </Toolbar>
      {list.length === 0 ? (
        <Card>
          <EmptyState icon={<Lightbulb className="size-7" />} title={d.ideas.some((i) => !i.deletedAt) ? 'ایده‌ای با این فیلترها نیست' : 'هنوز ایده‌ای ثبت نشده است.'} description="بانک ایده‌های شما برای پروژه‌ها و خدمات آینده" />
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {list.map((i) => (
            <Card key={i.id} className="flex flex-col p-4">
              <div className="flex items-start justify-between gap-2">
                <button type="button" onClick={() => openForm({ type: 'idea', id: i.id })} className="min-w-0 text-start">
                  <h3 className="font-semibold">{i.title}</h3>
                  {i.description && <p className="mt-1 line-clamp-3 text-sm text-fg-muted">{i.description}</p>}
                </button>
                <Menu
                  items={[
                    { label: 'ویرایش', icon: <Pencil />, onSelect: () => openForm({ type: 'idea', id: i.id }) },
                    { label: i.projectId ? 'مشاهده پروژه' : 'تبدیل به پروژه', icon: <FolderKanban />, onSelect: () => (i.projectId ? navigate(`/projects/${i.projectId}`) : convertIdeaToProject(i.id).then((p) => { toast.success('پروژه ساخته شد'); navigate(`/projects/${p.id}`); }).catch((e) => toast.error(toUserMessage(e)))) },
                    { label: 'تبدیل به تسک', icon: <SquareCheckBig />, onSelect: () => convertIdeaToTask(i.id).then(() => toast.success('تسک ساخته شد')).catch((e) => toast.error(toUserMessage(e))), hidden: !!i.taskId },
                    'sep',
                    ...options(IDEA_STATUS).filter((o) => o.value !== i.status).map((o) => ({ label: `وضعیت: ${o.label}`, onSelect: () => setIdeaStatus(i.id, o.value) })),
                    'sep',
                    { label: 'حذف', icon: <Trash2 />, danger: true, onSelect: () => askConfirm({ title: 'حذف ایده', message: `«${i.title}» به سطل بازیافت منتقل می‌شود.`, confirmLabel: 'حذف', tone: 'danger', onConfirm: () => softDelete('ideas', i.id) }) },
                  ]}
                />
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-1.5">
                <StatusBadge def={IDEA_STATUS[i.status]} />
                <PriorityBadge priority={i.priority} />
                {i.categoryId && <Badge>{catMap.get(i.categoryId)}</Badge>}
                {i.projectId && <Badge tone="primary">پروژه شد</Badge>}
                {i.taskId && <Badge tone="info">تسک شد</Badge>}
              </div>
              {(i.potentialRevenue || i.potentialCost || i.plannedDate) && (
                <div className="mt-auto flex flex-wrap gap-x-4 gap-y-1 border-t border-line pt-3 text-xs text-fg-subtle">
                  {i.potentialRevenue ? <span>درآمد احتمالی: <Money amount={i.potentialRevenue} className="text-fg" /></span> : null}
                  {i.potentialCost ? <span>هزینه: <Money amount={i.potentialCost} className="text-fg" /></span> : null}
                  {i.plannedDate && <span>برنامه: {formatJalali(i.plannedDate)}</span>}
                </div>
              )}
              {i.links.length > 0 && <div className="mt-2 text-xs text-fg-subtle">{faDigits(i.links.length)} لینک</div>}
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
