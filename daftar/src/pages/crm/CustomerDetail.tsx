import { useMemo } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { toast } from 'sonner';
import {
  Archive,
  ArchiveRestore,
  ArrowRight,
  AtSign,
  Building2,
  CalendarPlus,
  FolderKanban,
  Mail,
  MapPin,
  MessageCircle,
  MessageSquarePlus,
  NotebookPen,
  Pencil,
  Phone,
  Plus,
  SquareCheckBig,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { useData } from '@/store/data';
import { askConfirm, openForm } from '@/store/ui';
import { useToday } from '@/hooks/useToday';
import { usePaidMaps } from '@/hooks/useDerived';
import { faDigits } from '@/lib/digits';
import { formatJalali, localDateOf, relativeDay } from '@/lib/dates';
import { instagramHref, phoneHref, safeHref, whatsappHref } from '@/lib/text';
import { customerFinance, isFollowUpActive, sortFollowUps } from '@/domain/crm';
import { obligationSummary, planSummary } from '@/domain/obligations';
import { projectProgress, projectFinance } from '@/domain/projects';
import { FOLLOWUP_STATUS, INTERACTION_CHANNEL, OBLIGATION_STATUS, PROJECT_STATUS } from '@/domain/labels';
import { setCustomerArchived } from '@/services/crm';
import { softDelete } from '@/services/trash';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge, StatusBadge } from '@/components/ui/Badge';
import { DateText, KeyValue, Money, Progress, StatCard } from '@/components/ui/Display';
import { EmptyState, ErrorState } from '@/components/ui/States';
import { Tabs } from '@/components/ui/Tabs';
import { Menu } from '@/components/ui/Menu';
import { Timeline } from '@/components/domain/Timeline';
import { FollowUpCard, TaskRow, TxMobile } from '@/components/domain/Rows';
import { Avatar } from './Customers';

export default function CustomerDetail() {
  const { id = '' } = useParams();
  const today = useToday();
  const navigate = useNavigate();
  const d = useData(
    useShallow((s) => ({
      customers: s.customers,
      projects: s.projects,
      transactions: s.transactions,
      obligations: s.obligations,
      plans: s.installment_plans,
      installments: s.installments,
      tasks: s.tasks,
      follow_ups: s.follow_ups,
      interactions: s.interactions,
      notes: s.notes,
      activity: s.activity_log,
      accounts: s.accounts,
      categories: s.categories,
      channels: s.advertising_channels,
    })),
  );
  const paid = usePaidMaps();
  const c = d.customers.find((x) => x.id === id);

  const data = useMemo(() => {
    if (!c) return null;
    const projects = d.projects.filter((p) => !p.deletedAt && p.customerId === id);
    const txs = d.transactions.filter((t) => !t.deletedAt && t.customerId === id).sort((a, b) => (a.date < b.date ? 1 : -1));
    const obligations = d.obligations.filter((o) => !o.deletedAt && o.customerId === id).map((o) => ({ o, s: obligationSummary(o, paid.obligations.get(o.id) ?? 0, today) }));
    const plans = d.plans.filter((p) => !p.deletedAt && p.customerId === id).map((p) => ({ p, s: planSummary(p, d.installments, paid.installments, today) }));
    // receivables not tied to one of this customer's projects (those are already counted in project balances)
    const ownProjectIds = new Set(projects.map((p) => p.id));
    const openRec =
      obligations.filter((x) => x.o.direction === 'receivable' && !(x.o.projectId && ownProjectIds.has(x.o.projectId))).reduce((s, x) => s + x.s.remaining, 0) +
      plans.filter((x) => x.p.direction === 'receivable' && !(x.p.projectId && ownProjectIds.has(x.p.projectId))).reduce((s, x) => s + x.s.remainingAmount, 0);
    const fin = customerFinance(c, d.transactions, d.projects, openRec);
    const nextDue = [
      ...obligations.filter((x) => x.o.direction === 'receivable' && x.s.remaining > 0 && x.o.dueDate).map((x) => ({ date: x.o.dueDate!, amount: x.s.remaining })),
      ...plans.filter((x) => x.p.direction === 'receivable' && x.s.next).map((x) => ({ date: x.s.next!.dueDate, amount: x.s.next!.remaining })),
    ].sort((a, b) => (a.date < b.date ? -1 : 1))[0];
    return {
      projects,
      txs,
      obligations,
      plans,
      fin,
      nextDue,
      tasks: d.tasks.filter((t) => !t.deletedAt && t.customerId === id),
      followUps: d.follow_ups.filter((f) => !f.deletedAt && f.customerId === id),
      interactions: d.interactions.filter((i) => !i.deletedAt && i.customerId === id).sort((a, b) => (a.date < b.date ? 1 : -1)),
      notes: d.notes.filter((n) => !n.deletedAt && n.customerId === id),
      activity: d.activity.filter((a) => a.customerId === id),
    };
  }, [c, d, id, paid, today]);

  if (!c || !data) return <ErrorState title="مشتری پیدا نشد" description="ممکن است این مشتری حذف شده باشد." onRetry={() => navigate('/customers')} />;
  const activeFu = sortFollowUps(data.followUps.filter(isFollowUpActive));
  const accMap = new Map(d.accounts.map((a) => [a.id, a.name]));
  const catMap = new Map(d.categories.map((x) => [x.id, x.name]));
  const wa = whatsappHref(c.whatsapp || c.mobile);

  return (
    <div className="space-y-6">
      <Link to="/customers" className="inline-flex items-center gap-1 text-sm text-fg-subtle hover:text-fg">
        <ArrowRight className="size-4" /> مشتریان
      </Link>
      {c.deletedAt && <p className="rounded-xl bg-danger-soft px-4 py-2 text-sm text-danger-ink">این مشتری در سطل بازیافت است.</p>}
      <Card className="p-5">
        <div className="flex flex-wrap items-start gap-4">
          <Avatar name={c.fullName} size="lg" />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-bold">{c.fullName}</h1>
              {c.typeId && <Badge tone="violet">{catMap.get(c.typeId)}</Badge>}
              {c.sourceChannelId && <Badge>منبع: {d.channels.find((x) => x.id === c.sourceChannelId)?.name}</Badge>}
              {c.archivedAt && <Badge>بایگانی</Badge>}
              {c.leadId && (
                <Link to={`/leads/${c.leadId}`}>
                  <Badge tone="orange">از سرنخ</Badge>
                </Link>
              )}
            </div>
            <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-fg-muted">
              {c.businessName && (
                <span className="inline-flex items-center gap-1">
                  <Building2 className="size-4" />
                  {c.businessName}
                </span>
              )}
              {c.city && (
                <span className="inline-flex items-center gap-1">
                  <MapPin className="size-4" />
                  {c.city}
                </span>
              )}
              {c.mobile && (
                <span className="num inline-flex items-center gap-1" dir="ltr">
                  {faDigits(c.mobile)}
                  <Phone className="size-4" />
                </span>
              )}
              {c.email && (
                <span className="inline-flex items-center gap-1" dir="ltr">
                  {c.email}
                  <Mail className="size-4" />
                </span>
              )}
            </div>
            <div className="mt-2 text-xs text-fg-subtle">
              ثبت: {formatJalali(localDateOf(c.createdAt))} · آخرین تماس: {c.lastContactDate ? relativeDay(c.lastContactDate, today) : '—'}
              {activeFu[0] && <> · پیگیری بعدی: {relativeDay(activeFu[0].dueDate, today)}</>}
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {c.mobile && (
              <a href={phoneHref(c.mobile)} className="inline-flex h-10 items-center gap-2 rounded-xl border border-line bg-surface px-3 text-sm font-medium hover:bg-surface-2">
                <Phone className="size-4" /> تماس
              </a>
            )}
            {wa && (
              <a href={wa} target="_blank" rel="noopener noreferrer" className="inline-flex h-10 items-center gap-2 rounded-xl bg-success-soft px-3 text-sm font-medium text-success-ink hover:brightness-95">
                <MessageCircle className="size-4" /> واتساپ
              </a>
            )}
            {instagramHref(c.instagram) && (
              <a href={instagramHref(c.instagram)} target="_blank" rel="noopener noreferrer" className="inline-flex h-10 items-center gap-2 rounded-xl border border-line px-3 text-sm hover:bg-surface-2" aria-label="اینستاگرام">
                <AtSign className="size-4" />
              </a>
            )}
            {c.email && safeHref(`mailto:${c.email}`) && (
              <a href={`mailto:${c.email}`} className="inline-flex h-10 items-center gap-2 rounded-xl border border-line px-3 text-sm hover:bg-surface-2" aria-label="ایمیل">
                <Mail className="size-4" />
              </a>
            )}
            <Button icon={<Pencil className="size-4" />} onClick={() => openForm({ type: 'customer', id: c.id })}>
              ویرایش
            </Button>
            <Menu
              items={[
                { label: 'ثبت ارتباط', icon: <MessageSquarePlus />, onSelect: () => openForm({ type: 'interaction', customerId: c.id }) },
                { label: 'برنامه پیگیری', icon: <CalendarPlus />, onSelect: () => openForm({ type: 'follow_up', initial: { customerId: c.id } }) },
                { label: 'پروژه جدید', icon: <FolderKanban />, onSelect: () => openForm({ type: 'project', initial: { customerId: c.id } }) },
                { label: 'تسک جدید', icon: <SquareCheckBig />, onSelect: () => openForm({ type: 'task', initial: { customerId: c.id } }) },
                { label: 'ثبت درآمد از مشتری', icon: <TrendingUp />, onSelect: () => openForm({ type: 'transaction', txType: 'income', initial: { customerId: c.id } }) },
                { label: 'ثبت طلب از مشتری', icon: <Plus />, onSelect: () => openForm({ type: 'obligation', direction: 'receivable', initial: { customerId: c.id, counterpartyName: c.fullName } }) },
                { label: 'یادداشت', icon: <NotebookPen />, onSelect: () => openForm({ type: 'note', initial: { customerId: c.id } }) },
                'sep',
                c.archivedAt
                  ? { label: 'خروج از بایگانی', icon: <ArchiveRestore />, onSelect: () => setCustomerArchived(c.id, false).then(() => toast.success('از بایگانی خارج شد')) }
                  : { label: 'بایگانی', icon: <Archive />, onSelect: () => setCustomerArchived(c.id, true).then(() => toast.success('بایگانی شد')) },
                {
                  label: 'حذف',
                  icon: <Trash2 />,
                  danger: true,
                  onSelect: () =>
                    askConfirm({
                      title: 'حذف مشتری',
                      message: `«${c.fullName}» به سطل بازیافت منتقل می‌شود. پروژه‌ها و تراکنش‌های مرتبط حذف نمی‌شوند و می‌توانید مشتری را از تنظیمات بازگردانید. برای پنهان کردن مشتری، «بایگانی» گزینه بهتری است.`,
                      confirmLabel: 'انتقال به سطل بازیافت',
                      tone: 'danger',
                      onConfirm: async () => {
                        await softDelete('customers', c.id);
                        navigate('/customers');
                      },
                    }),
                },
              ]}
            />
          </div>
        </div>
      </Card>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <StatCard label="مجموع پرداختی مشتری" value={<Money amount={data.fin.totalPaid} unit={false} />} tone="success" />
        <StatCard label="مانده بدهی مشتری" value={<Money amount={data.fin.outstanding} unit={false} />} tone={data.fin.outstanding ? 'warning' : 'neutral'} />
        <StatCard label="ارزش کل پروژه‌ها" value={<Money amount={data.fin.totalProjectValue} unit={false} />} tone="primary" />
        <StatCard label="تعداد پروژه" value={faDigits(data.fin.projectCount)} tone="violet" />
        <StatCard label="آخرین پرداخت" value={data.fin.lastPayment ? <Money amount={data.fin.lastPayment.amount} unit={false} /> : '—'} hint={data.fin.lastPayment ? formatJalali(data.fin.lastPayment.date) : 'پرداختی ثبت نشده'} tone="info" />
        <StatCard label="پرداخت بعدی" value={data.nextDue ? <Money amount={data.nextDue.amount} unit={false} /> : '—'} hint={data.nextDue ? relativeDay(data.nextDue.date, today) : 'موعدی ثبت نشده'} tone="orange" />
      </div>

      <Tabs
        tabs={[
          {
            value: 'overview',
            label: 'خط زمانی',
            content: (
              <div className="grid gap-6 lg:grid-cols-3">
                <Card className="lg:col-span-2">
                  <CardHeader title="خط زمانی مشتری" />
                  <CardBody>
                    <Timeline entries={data.activity} />
                  </CardBody>
                </Card>
                <Card>
                  <CardHeader title="اطلاعات تماس" />
                  <CardBody>
                    <dl className="divide-y divide-line">
                      <KeyValue label="موبایل">{c.mobile ? <span dir="ltr" className="num">{faDigits(c.mobile)}</span> : '—'}</KeyValue>
                      <KeyValue label="تلفن دوم">{c.phone2 ? <span dir="ltr" className="num">{faDigits(c.phone2)}</span> : '—'}</KeyValue>
                      <KeyValue label="واتساپ">{c.whatsapp ? <span dir="ltr" className="num">{faDigits(c.whatsapp)}</span> : '—'}</KeyValue>
                      <KeyValue label="اینستاگرام">{c.instagram || '—'}</KeyValue>
                      <KeyValue label="ایمیل">{c.email || '—'}</KeyValue>
                      <KeyValue label="شهر">{c.city || '—'}</KeyValue>
                    </dl>
                    {c.notes && <p className="mt-3 rounded-xl bg-surface-2 p-3 text-sm whitespace-pre-wrap">{c.notes}</p>}
                  </CardBody>
                </Card>
              </div>
            ),
          },
          {
            value: 'projects',
            label: 'پروژه‌ها',
            count: data.projects.length,
            content: (
              <Card>
                {data.projects.length === 0 ? (
                  <EmptyState compact title="پروژه‌ای برای این مشتری ثبت نشده" action={<Button size="sm" variant="soft" icon={<Plus className="size-4" />} onClick={() => openForm({ type: 'project', initial: { customerId: c.id } })}>پروژه جدید</Button>} />
                ) : (
                  <ul className="divide-y divide-line">
                    {data.projects.map((p) => {
                      const f = projectFinance(p, d.transactions);
                      return (
                        <li key={p.id}>
                          <Link to={`/projects/${p.id}`} className="flex flex-wrap items-center gap-4 px-5 py-3 hover:bg-surface-2/60">
                            <div className="min-w-0 flex-1">
                              <div className="font-medium">{p.name}</div>
                              <div className="mt-1 flex items-center gap-2">
                                <StatusBadge def={PROJECT_STATUS[p.status]} />
                                {p.deadline && <span className="text-xs text-fg-subtle">موعد: {formatJalali(p.deadline)}</span>}
                              </div>
                            </div>
                            <div className="w-36">
                              <Progress value={projectProgress(p, d.tasks)} />
                            </div>
                            <div className="text-end text-xs text-fg-subtle">
                              قرارداد <Money amount={p.contractValue} className="font-medium text-fg" />
                              <div>
                                مانده <Money amount={f.remaining} />
                              </div>
                            </div>
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </Card>
            ),
          },
          {
            value: 'finance',
            label: 'امور مالی',
            count: data.txs.length,
            content: (
              <div className="grid gap-6 lg:grid-cols-2">
                <Card>
                  <CardHeader title="تراکنش‌ها" actions={<Button size="sm" variant="ghost" icon={<Plus className="size-4" />} onClick={() => openForm({ type: 'transaction', txType: 'income', initial: { customerId: c.id } })}>درآمد</Button>} />
                  {data.txs.length === 0 ? (
                    <EmptyState compact title="تراکنشی ثبت نشده" />
                  ) : (
                    <ul className="divide-y divide-line">
                      {data.txs.map((t) => (
                        <li key={t.id}>
                          <button type="button" className="w-full px-5 py-3 text-start hover:bg-surface-2/60" onClick={() => openForm({ type: 'transaction', id: t.id })}>
                            <TxMobile t={t} accountName={accMap.get(t.accountId)} categoryName={catMap.get(t.categoryId ?? '')} />
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </Card>
                <Card>
                  <CardHeader title="مطالبات و اقساط" actions={<Button size="sm" variant="ghost" icon={<Plus className="size-4" />} onClick={() => openForm({ type: 'obligation', direction: 'receivable', initial: { customerId: c.id, counterpartyName: c.fullName } })}>طلب</Button>} />
                  {data.obligations.length + data.plans.length === 0 ? (
                    <EmptyState compact title="مطالبه یا قسطی ثبت نشده" />
                  ) : (
                    <ul className="divide-y divide-line">
                      {data.obligations.map(({ o, s }) => (
                        <li key={o.id}>
                          <button type="button" onClick={() => openForm({ type: 'obligation_view', id: o.id })} className="flex w-full items-center justify-between gap-3 px-5 py-3 text-start hover:bg-surface-2/60">
                            <div>
                              <div className="text-sm font-medium">{o.title || (o.direction === 'receivable' ? 'طلب' : 'بدهی')}</div>
                              <div className="mt-1 flex items-center gap-2">
                                <StatusBadge def={OBLIGATION_STATUS[s.status]} />
                                {o.dueDate && <span className="text-xs text-fg-subtle">{formatJalali(o.dueDate)}</span>}
                              </div>
                            </div>
                            <Money amount={s.remaining} className="font-semibold" />
                          </button>
                        </li>
                      ))}
                      {data.plans.map(({ p, s }) => (
                        <li key={p.id}>
                          <button type="button" onClick={() => openForm({ type: 'installment_plan_view', id: p.id })} className="flex w-full items-center justify-between gap-3 px-5 py-3 text-start hover:bg-surface-2/60">
                            <div>
                              <div className="text-sm font-medium">{p.title}</div>
                              <div className="text-xs text-fg-subtle">
                                {faDigits(s.paidCount)} از {faDigits(p.count)} قسط
                              </div>
                            </div>
                            <Money amount={s.remainingAmount} className="font-semibold" />
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </Card>
              </div>
            ),
          },
          {
            value: 'tasks',
            label: 'تسک‌ها',
            count: data.tasks.filter((t) => t.status === 'todo' || t.status === 'in_progress').length,
            content: (
              <Card>
                <CardHeader title="تسک‌ها" actions={<Button size="sm" variant="ghost" icon={<Plus className="size-4" />} onClick={() => openForm({ type: 'task', initial: { customerId: c.id } })}>تسک</Button>} />
                {data.tasks.length === 0 ? (
                  <EmptyState compact title="تسکی ثبت نشده" />
                ) : (
                  <div className="divide-y divide-line">
                    {data.tasks
                      .slice()
                      .sort((a, b) => Number(a.status === 'done') - Number(b.status === 'done') || (a.dueDate ?? '9') .localeCompare(b.dueDate ?? '9'))
                      .map((t) => (
                        <TaskRow key={t.id} task={t} today={today} projectName={d.projects.find((p) => p.id === t.projectId)?.name} />
                      ))}
                  </div>
                )}
              </Card>
            ),
          },
          {
            value: 'followups',
            label: 'پیگیری و ارتباطات',
            count: activeFu.length,
            content: (
              <div className="grid gap-6 lg:grid-cols-2">
                <Card>
                  <CardHeader title="پیگیری‌ها" actions={<Button size="sm" variant="ghost" icon={<Plus className="size-4" />} onClick={() => openForm({ type: 'follow_up', initial: { customerId: c.id } })}>پیگیری</Button>} />
                  {data.followUps.length === 0 ? (
                    <EmptyState compact title="پیگیری ثبت نشده" />
                  ) : (
                    <div className="divide-y divide-line">
                      {activeFu.map((f) => (
                        <FollowUpCard key={f.id} fu={f} today={today} customer={c} />
                      ))}
                      {data.followUps
                        .filter((f) => !isFollowUpActive(f))
                        .sort((a, b) => (a.dueDate < b.dueDate ? 1 : -1))
                        .map((f) => (
                          <div key={f.id} className="flex items-center justify-between gap-2 px-4 py-3 text-sm">
                            <div>
                              <div className="text-fg-muted">{f.reason || 'پیگیری'}</div>
                              {f.result && <div className="text-xs text-fg-subtle">نتیجه: {f.result}</div>}
                            </div>
                            <div className="flex items-center gap-2">
                              <StatusBadge def={FOLLOWUP_STATUS[f.status]} />
                              <DateText date={f.dueDate} className="text-xs text-fg-subtle" />
                            </div>
                          </div>
                        ))}
                    </div>
                  )}
                </Card>
                <Card>
                  <CardHeader title="سوابق ارتباط" actions={<Button size="sm" variant="ghost" icon={<Plus className="size-4" />} onClick={() => openForm({ type: 'interaction', customerId: c.id })}>ثبت ارتباط</Button>} />
                  {data.interactions.length === 0 ? (
                    <EmptyState compact title="ارتباطی ثبت نشده" />
                  ) : (
                    <ul className="divide-y divide-line">
                      {data.interactions.map((i) => (
                        <li key={i.id} className="px-5 py-3">
                          <div className="flex items-center gap-2 text-xs text-fg-subtle">
                            <Badge tone="info">{INTERACTION_CHANNEL[i.channel]}</Badge>
                            <DateText date={i.date} />
                          </div>
                          <p className="mt-1 text-sm">{i.summary}</p>
                        </li>
                      ))}
                    </ul>
                  )}
                </Card>
              </div>
            ),
          },
          {
            value: 'notes',
            label: 'یادداشت‌ها',
            count: data.notes.length,
            content: (
              <Card>
                <CardHeader title="یادداشت‌ها" actions={<Button size="sm" variant="ghost" icon={<Plus className="size-4" />} onClick={() => openForm({ type: 'note', initial: { customerId: c.id } })}>یادداشت</Button>} />
                {data.notes.length === 0 ? (
                  <EmptyState compact title="یادداشتی ثبت نشده" />
                ) : (
                  <ul className="divide-y divide-line">
                    {data.notes.map((n) => (
                      <li key={n.id}>
                        <button type="button" onClick={() => openForm({ type: 'note', id: n.id })} className="w-full px-5 py-3 text-start hover:bg-surface-2/60">
                          <div className="font-medium">{n.title || 'بدون عنوان'}</div>
                          <p className="mt-1 line-clamp-2 text-sm text-fg-muted">{n.content}</p>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
            ),
          },
        ]}
      />
    </div>
  );
}
