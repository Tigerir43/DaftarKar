import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { Bot, ExternalLink, Pencil, Plus, Star, Trash2 } from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { useData } from '@/store/data';
import { askConfirm, openForm } from '@/store/ui';
import { cn } from '@/lib/cn';
import { matchesQuery, normalizeUrl, safeHref } from '@/lib/text';
import { faDigits } from '@/lib/digits';
import { useBusyAction } from '@/hooks/useBusyAction';
import { PRICING_TYPE, options } from '@/domain/labels';
import { createAiTool, toggleAiToolFavorite } from '@/services/content';
import { softDelete } from '@/services/trash';
import { Card } from '@/components/ui/Card';
import { Button, IconButton } from '@/components/ui/Button';
import { Checkbox, Input, Select } from '@/components/ui/Field';
import { SearchInput } from '@/components/ui/SearchInput';
import { EmptyState } from '@/components/ui/States';
import { Badge, StatusBadge } from '@/components/ui/Badge';
import { Menu } from '@/components/ui/Menu';
import { PageHeader, Toolbar } from '@/components/ui/Page';

export default function AiTools() {
  const d = useData(useShallow((s) => ({ tools: s.ai_tools, categories: s.categories })));
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('');
  const [pricing, setPricing] = useState('');
  const [favOnly, setFavOnly] = useState(false);
  const [showInactive, setShowInactive] = useState(false);
  const [sort, setSort] = useState('favorite');
  const [quick, setQuick] = useState({ name: '', url: '' });
  const catMap = useMemo(() => new Map(d.categories.map((c) => [c.id, c.name])), [d.categories]);
  const list = useMemo(
    () =>
      d.tools
        .filter((t) => !t.deletedAt && (showInactive || t.isActive) && (!favOnly || t.favorite) && (!cat || t.categoryId === cat) && (!pricing || t.pricingType === pricing))
        .filter((t) => !q || matchesQuery(q, t.name, t.description, t.whatItDoes, t.notes, t.tags, catMap.get(t.categoryId ?? ''), t.url))
        .sort((a, b) =>
          sort === 'name' ? a.name.localeCompare(b.name) : sort === 'rating' ? (b.rating ?? 0) - (a.rating ?? 0) : sort === 'newest' ? b.createdAt.localeCompare(a.createdAt) : Number(b.favorite) - Number(a.favorite) || (b.rating ?? 0) - (a.rating ?? 0),
        ),
    [d.tools, showInactive, favOnly, cat, pricing, q, sort, catMap],
  );
  const categoryCounts = useMemo(() => {
    const m = new Map<string, number>();
    for (const t of d.tools) if (!t.deletedAt && t.categoryId) m.set(t.categoryId, (m.get(t.categoryId) ?? 0) + 1);
    return m;
  }, [d.tools]);

  const quickAction = useBusyAction();
  function addQuick() {
    if (!quick.name.trim() || !quick.url.trim()) return toast.error('نام و آدرس را وارد کنید.');
    if (!normalizeUrl(quick.url)) return toast.error('آدرس وب‌سایت معتبر نیست.');
    quickAction.run(async () => {
      await createAiTool(quick);
      setQuick({ name: '', url: '' });
    }, 'ابزار اضافه شد');
  }

  return (
    <div>
      <PageHeader title="ابزارهای هوش مصنوعی" description="مجموعه شخصی شما از ابزارها و سایت‌های هوش مصنوعی" icon={<Bot />} actions={<Button variant="primary" icon={<Plus className="size-4" />} onClick={() => openForm({ type: 'ai_tool' })}>ابزار با جزئیات</Button>} />
      <Card className="mb-5 p-3">
        <form
          className="flex flex-col gap-2 sm:flex-row"
          onSubmit={(e) => {
            e.preventDefault();
            addQuick();
          }}
        >
          <Input value={quick.name} onChange={(e) => setQuick({ ...quick, name: e.target.value })} placeholder="نام ابزار" aria-label="نام ابزار" />
          <Input value={quick.url} onChange={(e) => setQuick({ ...quick, url: e.target.value })} placeholder="آدرس وب‌سایت (example.com)" dir="ltr" className="text-left" aria-label="آدرس ابزار" />
          <Button type="submit" variant="primary" loading={quickAction.busy} icon={<Plus className="size-4" />}>
            افزودن سریع
          </Button>
        </form>
      </Card>
      <Toolbar>
        <SearchInput value={q} onChange={setQ} placeholder="جستجو در نام، توضیح، دسته، برچسب، یادداشت…" className="w-full sm:w-72" />
        <div className="w-40">
          <Select aria-label="دسته" value={cat} placeholder="همه دسته‌ها" options={d.categories.filter((c) => c.kind === 'aiTool').map((c) => ({ value: c.id, label: `${c.name}${categoryCounts.get(c.id) ? ` (${faDigits(categoryCounts.get(c.id)!)})` : ''}` }))} onValueChange={setCat} />
        </div>
        <div className="w-36">
          <Select aria-label="قیمت‌گذاری" value={pricing} placeholder="همه قیمت‌ها" options={options(PRICING_TYPE)} onValueChange={setPricing} />
        </div>
        <div className="w-36">
          <Select
            aria-label="مرتب‌سازی"
            value={sort}
            options={[
              { value: 'favorite', label: 'علاقه‌مندی‌ها اول' },
              { value: 'rating', label: 'امتیاز' },
              { value: 'name', label: 'نام' },
              { value: 'newest', label: 'جدیدترین' },
            ]}
            onValueChange={setSort}
          />
        </div>
        <Checkbox checked={favOnly} onChange={setFavOnly} label="فقط علاقه‌مندی‌ها" />
        <Checkbox checked={showInactive} onChange={setShowInactive} label="نمایش غیرفعال‌ها" />
      </Toolbar>
      {list.length === 0 ? (
        <Card>
          <EmptyState
            icon={<Bot className="size-7" />}
            title={d.tools.some((t) => !t.deletedAt) ? 'ابزاری با این فیلترها پیدا نشد' : 'هنوز ابزاری اضافه نکرده‌اید.'}
            description="ابزارهای هوش مصنوعی که پیدا می‌کنید را با نام و آدرس ذخیره کنید تا همیشه در دسترس باشند."
          />
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {list.map((t) => (
            <Card key={t.id} className={cn('flex flex-col p-4', !t.isActive && 'opacity-60')}>
              <div className="flex items-start gap-3">
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-violet-soft font-bold text-violet-ink" aria-hidden>
                  {t.name.charAt(0).toUpperCase()}
                </span>
                <div className="min-w-0 flex-1">
                  <button type="button" onClick={() => openForm({ type: 'ai_tool', id: t.id })} className="text-start font-semibold hover:text-primary-ink">
                    {t.name}
                  </button>
                  <a href={safeHref(t.url)} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 truncate text-xs text-fg-subtle hover:text-primary-ink" dir="ltr">
                    <ExternalLink className="size-3 shrink-0" />
                    {t.url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '')}
                  </a>
                </div>
                <IconButton size="sm" label={t.favorite ? 'حذف از علاقه‌مندی‌ها' : 'افزودن به علاقه‌مندی‌ها'} onClick={() => toggleAiToolFavorite(t.id)}>
                  <Star className={cn('size-4', t.favorite && 'fill-amber-400 text-amber-400')} />
                </IconButton>
                <Menu
                  items={[
                    { label: 'ویرایش', icon: <Pencil />, onSelect: () => openForm({ type: 'ai_tool', id: t.id }) },
                    { label: 'حذف', icon: <Trash2 />, danger: true, onSelect: () => askConfirm({ title: 'حذف ابزار', message: `«${t.name}» حذف شود؟`, confirmLabel: 'حذف', tone: 'danger', onConfirm: () => softDelete('ai_tools', t.id) }) },
                  ]}
                />
              </div>
              {(t.whatItDoes || t.description) && <p className="mt-3 line-clamp-3 text-sm text-fg-muted">{t.whatItDoes || t.description}</p>}
              <div className="mt-auto flex flex-wrap items-center gap-1.5 pt-3">
                {t.categoryId && <Badge tone="violet">{catMap.get(t.categoryId)}</Badge>}
                <StatusBadge def={PRICING_TYPE[t.pricingType]} />
                {t.rating && <Badge tone="warning">{'★'.repeat(t.rating)}</Badge>}
                {t.tags.slice(0, 3).map((tag) => (
                  <Badge key={tag}>#{tag}</Badge>
                ))}
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
