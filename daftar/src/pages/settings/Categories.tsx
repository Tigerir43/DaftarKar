import { useState } from 'react';
import { toast } from 'sonner';
import { Archive, ArchiveRestore, Check, Pencil, Plus, Trash2, X } from 'lucide-react';
import { useData } from '@/store/data';
import { askConfirm, openForm } from '@/store/ui';
import { CATEGORY_KIND_LABELS, PALETTE } from '@/db/defaults';
import type { Category, CategoryKind } from '@/db/types';
import { createCategory, deleteCategory, updateCategory } from '@/services/settings';
import { toUserMessage } from '@/lib/errors';
import { cn } from '@/lib/cn';
import { Card, CardHeader } from '@/components/ui/Card';
import { Button, IconButton } from '@/components/ui/Button';
import { Input } from '@/components/ui/Field';
import { Badge } from '@/components/ui/Badge';
import { deleteChannel, updateChannel } from '@/services/marketing';

const KINDS = Object.keys(CATEGORY_KIND_LABELS) as CategoryKind[];

export function CategoriesSettings() {
  const [kind, setKind] = useState<CategoryKind | 'channels'>('expense');
  return (
    <div className="grid gap-6 lg:grid-cols-[14rem_1fr]">
      <nav aria-label="نوع دسته‌بندی" className="flex gap-1 overflow-x-auto lg:flex-col">
        {[...KINDS.map((k) => ({ k, label: CATEGORY_KIND_LABELS[k] })), { k: 'channels' as const, label: 'منابع سرنخ / کانال‌ها' }].map(({ k, label }) => (
          <button key={k} type="button" onClick={() => setKind(k)} className={cn('shrink-0 rounded-xl px-3 py-2 text-start text-sm font-medium whitespace-nowrap', kind === k ? 'bg-primary-soft text-primary-ink' : 'text-fg-muted hover:bg-surface-2')}>
            {label}
          </button>
        ))}
      </nav>
      {kind === 'channels' ? <ChannelList /> : <CategoryList kind={kind} />}
    </div>
  );
}

function CategoryList({ kind }: { kind: CategoryKind }) {
  const all = useData((s) => s.categories);
  const list = all.filter((c) => c.kind === kind).sort((a, b) => Number(a.archived) - Number(b.archived) || a.order - b.order);
  const [name, setName] = useState('');
  return (
    <Card>
      <CardHeader title={CATEGORY_KIND_LABELS[kind]} description="دسته‌های استفاده‌شده به جای حذف بایگانی می‌شوند تا سوابق قبلی سالم بمانند" />
      <form
        className="flex gap-2 border-b border-line px-5 pb-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (!name.trim()) return;
          createCategory(kind, name)
            .then(() => {
              setName('');
              toast.success('دسته اضافه شد');
            })
            .catch((err) => toast.error(toUserMessage(err)));
        }}
      >
        <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="نام دسته جدید" aria-label="نام دسته جدید" />
        <Button type="submit" variant="primary" icon={<Plus className="size-4" />} disabled={!name.trim()}>
          افزودن
        </Button>
      </form>
      <ul className="divide-y divide-line">
        {list.map((c) => (
          <CategoryItem key={c.id} c={c} />
        ))}
        {list.length === 0 && <li className="px-5 py-6 text-center text-sm text-fg-subtle">دسته‌ای تعریف نشده</li>}
      </ul>
    </Card>
  );
}

function CategoryItem({ c }: { c: Category }) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(c.name);
  const save = () =>
    updateCategory(c.id, { name })
      .then(() => setEditing(false))
      .catch((e) => toast.error(toUserMessage(e)));
  return (
    <li className={cn('flex items-center gap-3 px-5 py-2.5', c.archived && 'opacity-60')}>
      <ColorDot color={c.color} onChange={(color) => updateCategory(c.id, { color })} />
      {editing ? (
        <form
          className="flex flex-1 gap-1"
          onSubmit={(e) => {
            e.preventDefault();
            save();
          }}
        >
          <Input value={name} onChange={(e) => setName(e.target.value)} autoFocus aria-label="نام دسته" />
          <IconButton type="submit" label="ذخیره" size="sm">
            <Check className="size-4" />
          </IconButton>
          <IconButton label="انصراف" size="sm" onClick={() => { setEditing(false); setName(c.name); }}>
            <X className="size-4" />
          </IconButton>
        </form>
      ) : (
        <span className="flex-1 text-sm">
          {c.name} {c.archived && <Badge>بایگانی</Badge>}
        </span>
      )}
      {!editing && (
        <div className="flex">
          <IconButton size="sm" label="تغییر نام" onClick={() => setEditing(true)}>
            <Pencil className="size-4" />
          </IconButton>
          <IconButton size="sm" label={c.archived ? 'خروج از بایگانی' : 'بایگانی'} onClick={() => updateCategory(c.id, { archived: !c.archived })}>
            {c.archived ? <ArchiveRestore className="size-4" /> : <Archive className="size-4" />}
          </IconButton>
          <IconButton
            size="sm"
            label="حذف"
            onClick={() =>
              askConfirm({
                title: 'حذف دسته',
                message: `اگر «${c.name}» در رکوردی استفاده شده باشد، به جای حذف بایگانی می‌شود تا سوابق سالم بمانند.`,
                confirmLabel: 'حذف',
                tone: 'danger',
                onConfirm: () => deleteCategory(c.id).then((r) => toast.success(r === 'archived' ? 'دسته در حال استفاده بود و بایگانی شد' : 'دسته حذف شد')),
              })
            }
          >
            <Trash2 className="size-4" />
          </IconButton>
        </div>
      )}
    </li>
  );
}

function ColorDot({ color, onChange }: { color: string | null; onChange: (c: string) => void }) {
  return (
    <div className="relative">
      <select value={color ?? ''} onChange={(e) => onChange(e.target.value)} className="absolute inset-0 cursor-pointer opacity-0" aria-label="رنگ دسته">
        {PALETTE.map((p, i) => (
          <option key={p} value={p}>
            رنگ {i + 1}
          </option>
        ))}
      </select>
      <span className="block size-5 rounded-full ring-2 ring-surface" style={{ background: color ?? '#94a3b8' }} aria-hidden />
    </div>
  );
}

function ChannelList() {
  const channels = useData((s) => s.advertising_channels).slice().sort((a, b) => a.order - b.order);
  return (
    <Card>
      <CardHeader title="منابع سرنخ و کانال‌های تبلیغاتی" description="همین فهرست برای منبع سرنخ/مشتری و کانال کمپین‌ها استفاده می‌شود" actions={<Button size="sm" variant="soft" icon={<Plus className="size-4" />} onClick={() => openForm({ type: 'channel' })}>کانال جدید</Button>} />
      <ul className="divide-y divide-line">
        {channels.map((c) => (
          <li key={c.id} className={cn('flex items-center gap-3 px-5 py-2.5', !c.isActive && 'opacity-60')}>
            <ColorDot color={c.color} onChange={(color) => updateChannel(c.id, { ...c, color })} />
            <span className="flex-1 text-sm">
              {c.name} {!c.isActive && <Badge>غیرفعال</Badge>}
            </span>
            <IconButton size="sm" label="ویرایش" onClick={() => openForm({ type: 'channel', id: c.id })}>
              <Pencil className="size-4" />
            </IconButton>
            <IconButton size="sm" label="حذف" onClick={() => askConfirm({ title: 'حذف کانال', message: `«${c.name}» حذف شود؟ کانال‌های در حال استفاده فقط غیرفعال می‌شوند.`, confirmLabel: 'حذف', tone: 'danger', onConfirm: () => deleteChannel(c.id) })}>
              <Trash2 className="size-4" />
            </IconButton>
          </li>
        ))}
      </ul>
    </Card>
  );
}

