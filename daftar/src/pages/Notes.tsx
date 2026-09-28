import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { toast } from 'sonner';
import { FolderKanban, NotebookPen, Pin, PinOff, Plus, Trash2, User } from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { useData } from '@/store/data';
import { askConfirm, openForm } from '@/store/ui';
import { cn } from '@/lib/cn';
import { matchesQuery } from '@/lib/text';
import { formatDateTime } from '@/lib/dates';
import { toUserMessage } from '@/lib/errors';
import { createNote, toggleNotePinned } from '@/services/content';
import { softDelete } from '@/services/trash';
import { Card } from '@/components/ui/Card';
import { Button, IconButton } from '@/components/ui/Button';
import { Select, Textarea } from '@/components/ui/Field';
import { SearchInput } from '@/components/ui/SearchInput';
import { EmptyState } from '@/components/ui/States';
import { Badge } from '@/components/ui/Badge';
import { PageHeader, Toolbar } from '@/components/ui/Page';

export default function Notes() {
  const d = useData(useShallow((s) => ({ notes: s.notes, categories: s.categories, customers: s.customers, projects: s.projects })));
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('');
  const [tag, setTag] = useState('');
  const [quick, setQuick] = useState('');
  const catMap = useMemo(() => new Map(d.categories.map((c) => [c.id, c.name])), [d.categories]);
  const custMap = useMemo(() => new Map(d.customers.map((c) => [c.id, c.fullName])), [d.customers]);
  const projMap = useMemo(() => new Map(d.projects.map((p) => [p.id, p.name])), [d.projects]);
  const allTags = useMemo(() => Array.from(new Set(d.notes.filter((n) => !n.deletedAt).flatMap((n) => n.tags))).sort(), [d.notes]);
  const list = useMemo(
    () =>
      d.notes
        .filter((n) => !n.deletedAt && (!cat || n.categoryId === cat) && (!tag || n.tags.includes(tag)) && (!q || matchesQuery(q, n.title, n.content, n.tags, custMap.get(n.customerId ?? ''), projMap.get(n.projectId ?? ''))))
        .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt.localeCompare(a.updatedAt)),
    [d.notes, cat, tag, q, custMap, projMap],
  );
  return (
    <div>
      <PageHeader title="یادداشت‌ها" description="چیزهایی که نباید فراموش شوند" icon={<NotebookPen />} actions={<Button variant="primary" icon={<Plus className="size-4" />} onClick={() => openForm({ type: 'note' })}>یادداشت جدید</Button>} />
      <Card className="mb-5 p-3">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!quick.trim()) return;
            const [first, ...rest] = quick.trim().split('\n');
            createNote({ title: rest.length ? first : '', content: rest.length ? rest.join('\n') : first })
              .then(() => {
                setQuick('');
                toast.success('یادداشت ذخیره شد');
              })
              .catch((err) => toast.error(toUserMessage(err)));
          }}
        >
          <Textarea value={quick} onChange={(e) => setQuick(e.target.value)} placeholder="یادداشت سریع… (خط اول = عنوان)" rows={2} aria-label="یادداشت سریع" onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) (e.currentTarget.form as HTMLFormElement).requestSubmit(); }} />
          <div className="mt-2 flex justify-end">
            <Button type="submit" size="sm" variant="primary" disabled={!quick.trim()}>
              ذخیره
            </Button>
          </div>
        </form>
      </Card>
      <Toolbar>
        <SearchInput value={q} onChange={setQ} className="w-full sm:w-64" />
        <div className="w-40">
          <Select aria-label="دسته" value={cat} placeholder="همه دسته‌ها" options={d.categories.filter((c) => c.kind === 'note').map((c) => ({ value: c.id, label: c.name }))} onValueChange={setCat} />
        </div>
        {allTags.length > 0 && (
          <div className="w-40">
            <Select aria-label="برچسب" value={tag} placeholder="همه برچسب‌ها" options={allTags.map((t) => ({ value: t, label: `#${t}` }))} onValueChange={setTag} />
          </div>
        )}
      </Toolbar>
      {list.length === 0 ? (
        <Card>
          <EmptyState icon={<NotebookPen className="size-7" />} title={d.notes.some((n) => !n.deletedAt) ? 'یادداشتی پیدا نشد' : 'هنوز یادداشتی ننوشته‌اید.'} />
        </Card>
      ) : (
        <div className="columns-1 gap-4 sm:columns-2 xl:columns-3">
          {list.map((n) => (
            <Card key={n.id} className={cn('mb-4 break-inside-avoid p-4', n.pinned && 'border-warning/50 bg-warning-soft/30')}>
              <div className="flex items-start justify-between gap-2">
                <button type="button" onClick={() => openForm({ type: 'note', id: n.id })} className="min-w-0 text-start">
                  {n.title && <h3 className="font-semibold">{n.title}</h3>}
                  <p className="mt-1 line-clamp-[8] text-sm whitespace-pre-wrap text-fg-muted">{n.content}</p>
                </button>
                <div className="flex shrink-0">
                  <IconButton size="sm" label={n.pinned ? 'برداشتن سنجاق' : 'سنجاق کردن'} onClick={() => toggleNotePinned(n.id)}>
                    {n.pinned ? <PinOff className="size-4" /> : <Pin className="size-4" />}
                  </IconButton>
                  <IconButton size="sm" label="حذف" onClick={() => askConfirm({ title: 'حذف یادداشت', message: 'یادداشت به سطل بازیافت منتقل می‌شود.', confirmLabel: 'حذف', tone: 'danger', onConfirm: () => softDelete('notes', n.id) })}>
                    <Trash2 className="size-4" />
                  </IconButton>
                </div>
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-1.5 text-xs text-fg-subtle">
                {n.pinned && <Badge tone="warning">سنجاق‌شده</Badge>}
                {n.categoryId && <Badge>{catMap.get(n.categoryId)}</Badge>}
                {n.tags.map((t) => (
                  <button key={t} type="button" onClick={() => setTag(t)}>
                    <Badge tone="info">#{t}</Badge>
                  </button>
                ))}
                {n.customerId && (
                  <Link to={`/customers/${n.customerId}`} className="inline-flex items-center gap-0.5 hover:text-fg">
                    <User className="size-3" />
                    {custMap.get(n.customerId)}
                  </Link>
                )}
                {n.projectId && (
                  <Link to={`/projects/${n.projectId}`} className="inline-flex items-center gap-0.5 hover:text-fg">
                    <FolderKanban className="size-3" />
                    {projMap.get(n.projectId)}
                  </Link>
                )}
                <span className="num ms-auto">{formatDateTime(n.updatedAt)}</span>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
