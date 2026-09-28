import { useMemo } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { toast } from 'sonner';
import { ArrowRight, BellOff, CalendarPlus, MessageCircle, MessageSquarePlus, Pencil, Phone, Trash2, UserRoundCheck, XCircle } from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { useData } from '@/store/data';
import { askConfirm, openForm } from '@/store/ui';
import { useToday } from '@/hooks/useToday';
import { faDigits } from '@/lib/digits';
import { formatJalali, formatDateTime } from '@/lib/dates';
import { phoneHref, whatsappHref } from '@/lib/text';
import { toUserMessage } from '@/lib/errors';
import { FOLLOWUP_STATUS, INTERACTION_CHANNEL, LEAD_STATUS, OPEN_LEAD_STATUSES } from '@/domain/labels';
import { isFollowUpActive, sortFollowUps } from '@/domain/crm';
import type { LeadStatus } from '@/db/types';
import { setLeadStatus } from '@/services/crm';
import { softDelete } from '@/services/trash';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge, StatusBadge } from '@/components/ui/Badge';
import { DateText, KeyValue, Money } from '@/components/ui/Display';
import { EmptyState, ErrorState } from '@/components/ui/States';
import { Timeline } from '@/components/domain/Timeline';
import { FollowUpCard } from '@/components/domain/Rows';
import { Avatar } from './Customers';

export default function LeadDetail() {
  const { id = '' } = useParams();
  const today = useToday();
  const navigate = useNavigate();
  const d = useData(useShallow((s) => ({ leads: s.leads, follow_ups: s.follow_ups, interactions: s.interactions, activity: s.activity_log, channels: s.advertising_channels, campaigns: s.advertising_campaigns })));
  const lead = d.leads.find((l) => l.id === id);
  const fus = useMemo(() => d.follow_ups.filter((f) => !f.deletedAt && f.leadId === id), [d.follow_ups, id]);
  const interactions = useMemo(() => d.interactions.filter((i) => !i.deletedAt && i.leadId === id).sort((a, b) => (a.date < b.date ? 1 : -1)), [d.interactions, id]);
  if (!lead) return <ErrorState title="سرنخ پیدا نشد" onRetry={() => navigate('/leads')} />;
  const active = sortFollowUps(fus.filter(isFollowUpActive));
  const open = OPEN_LEAD_STATUSES.includes(lead.status);
  const change = (s: LeadStatus) => setLeadStatus(lead.id, s).then(() => toast.success(`وضعیت: ${LEAD_STATUS[s].label}`)).catch((e) => toast.error(toUserMessage(e)));
  const wa = whatsappHref(lead.phone);

  return (
    <div className="space-y-6">
      <Link to="/leads" className="inline-flex items-center gap-1 text-sm text-fg-subtle hover:text-fg">
        <ArrowRight className="size-4" /> سرنخ‌ها
      </Link>
      <Card className="p-5">
        <div className="flex flex-wrap items-start gap-4">
          <Avatar name={lead.name} size="lg" />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-bold">{lead.name}</h1>
              <StatusBadge def={LEAD_STATUS[lead.status]} />
            </div>
            <p className="mt-1 text-sm text-fg-muted">{[lead.requestedService, lead.business].filter(Boolean).join(' · ') || '—'}</p>
            {lead.convertedCustomerId && (
              <Link to={`/customers/${lead.convertedCustomerId}`} className="mt-2 inline-flex items-center gap-1 text-sm font-medium text-success-ink hover:underline">
                <UserRoundCheck className="size-4" /> به مشتری تبدیل شده ({lead.convertedAt ? formatDateTime(lead.convertedAt) : ''}) — مشاهده پرونده مشتری
              </Link>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            {lead.phone && (
              <a href={phoneHref(lead.phone)} className="inline-flex h-10 items-center gap-2 rounded-xl border border-line px-3 text-sm font-medium hover:bg-surface-2">
                <Phone className="size-4" /> تماس
              </a>
            )}
            {wa && (
              <a href={wa} target="_blank" rel="noopener noreferrer" className="inline-flex h-10 items-center gap-2 rounded-xl bg-success-soft px-3 text-sm font-medium text-success-ink">
                <MessageCircle className="size-4" /> واتساپ
              </a>
            )}
            {!lead.convertedCustomerId && (
              <Button variant="primary" icon={<UserRoundCheck className="size-4" />} onClick={() => openForm({ type: 'lead_convert', leadId: lead.id, onSaved: (cid) => navigate(`/customers/${cid}`) })}>
                تبدیل به مشتری
              </Button>
            )}
            <Button icon={<Pencil className="size-4" />} onClick={() => openForm({ type: 'lead', id: lead.id })}>
              ویرایش
            </Button>
          </div>
        </div>
        {!lead.convertedCustomerId && (
          <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-line pt-4">
            <span className="text-sm text-fg-subtle">تغییر وضعیت:</span>
            {(['new', 'contacted', 'negotiating', 'waiting'] as LeadStatus[]).map((s) => (
              <Button key={s} size="sm" variant={lead.status === s ? 'soft' : 'ghost'} onClick={() => change(s)} aria-pressed={lead.status === s}>
                {LEAD_STATUS[s].label}
              </Button>
            ))}
            <Button size="sm" variant="ghost" className="text-danger" icon={<XCircle className="size-4" />} onClick={() => change('lost')} disabled={lead.status === 'lost'}>
              از دست رفت
            </Button>
            <Button
              size="sm"
              variant="ghost"
              icon={<BellOff className="size-4" />}
              disabled={lead.status === 'no_followup'}
              onClick={() =>
                askConfirm({ title: 'نیاز به پیگیری ندارد', message: 'پیگیری‌های باز این سرنخ لغو می‌شوند و دیگر پیگیری جدیدی برای آن ساخته نمی‌شود.', confirmLabel: 'تأیید', onConfirm: () => change('no_followup') })
              }
            >
              نیاز به پیگیری ندارد
            </Button>
          </div>
        )}
      </Card>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card>
            <CardHeader title="پیگیری‌ها" actions={open && <Button size="sm" variant="ghost" icon={<CalendarPlus className="size-4" />} onClick={() => openForm({ type: 'follow_up', initial: { leadId: lead.id } })}>پیگیری جدید</Button>} />
            {!open && !lead.convertedCustomerId && <p className="px-5 pb-3 text-xs text-fg-subtle">در این وضعیت پیگیری جدیدی ساخته نمی‌شود.</p>}
            {fus.length === 0 ? (
              <EmptyState compact title="پیگیری ثبت نشده" />
            ) : (
              <div className="divide-y divide-line">
                {active.map((f) => (
                  <FollowUpCard key={f.id} fu={f} today={today} lead={lead} />
                ))}
                {fus
                  .filter((f) => !isFollowUpActive(f))
                  .sort((a, b) => (a.dueDate < b.dueDate ? 1 : -1))
                  .map((f) => (
                    <div key={f.id} className="flex items-center justify-between px-4 py-3 text-sm">
                      <span className="text-fg-muted">
                        {f.reason || 'پیگیری'}
                        {f.result && <span className="block text-xs text-fg-subtle">نتیجه: {f.result}</span>}
                      </span>
                      <span className="flex items-center gap-2">
                        <StatusBadge def={FOLLOWUP_STATUS[f.status]} />
                        <DateText date={f.dueDate} className="text-xs text-fg-subtle" />
                      </span>
                    </div>
                  ))}
              </div>
            )}
          </Card>
          <Card>
            <CardHeader title="سوابق ارتباط" actions={<Button size="sm" variant="ghost" icon={<MessageSquarePlus className="size-4" />} onClick={() => openForm({ type: 'interaction', leadId: lead.id })}>ثبت ارتباط</Button>} />
            {interactions.length === 0 ? (
              <EmptyState compact title="ارتباطی ثبت نشده" />
            ) : (
              <ul className="divide-y divide-line">
                {interactions.map((i) => (
                  <li key={i.id} className="px-5 py-3">
                    <div className="flex items-center gap-2">
                      <Badge tone="info">{INTERACTION_CHANNEL[i.channel]}</Badge>
                      <DateText date={i.date} className="text-xs text-fg-subtle" />
                    </div>
                    <p className="mt-1 text-sm">{i.summary}</p>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <Card>
            <CardHeader title="خط زمانی" />
            <CardBody>
              <Timeline entries={d.activity.filter((a) => a.leadId === id)} />
            </CardBody>
          </Card>
        </div>
        <Card className="self-start">
          <CardHeader title="مشخصات" />
          <CardBody>
            <dl className="divide-y divide-line">
              <KeyValue label="تلفن">{lead.phone ? <span dir="ltr" className="num">{faDigits(lead.phone)}</span> : '—'}</KeyValue>
              <KeyValue label="کسب‌وکار">{lead.business || '—'}</KeyValue>
              <KeyValue label="خدمت درخواستی">{lead.requestedService || '—'}</KeyValue>
              <KeyValue label="ارزش تخمینی">{lead.estimatedValue ? <Money amount={lead.estimatedValue} /> : 'نامشخص'}</KeyValue>
              <KeyValue label="منبع">{d.channels.find((c) => c.id === lead.sourceChannelId)?.name ?? '—'}</KeyValue>
              <KeyValue label="کمپین">{d.campaigns.find((c) => c.id === lead.campaignId)?.name ?? '—'}</KeyValue>
              <KeyValue label="اولین تماس">{formatJalali(lead.initialContactDate)}</KeyValue>
              <KeyValue label="آخرین تماس">{lead.lastContactDate ? formatJalali(lead.lastContactDate) : '—'}</KeyValue>
            </dl>
            {lead.notes && <p className="mt-3 rounded-xl bg-surface-2 p-3 text-sm whitespace-pre-wrap">{lead.notes}</p>}
            <Button
              variant="ghost"
              size="sm"
              className="mt-4 text-danger"
              icon={<Trash2 className="size-4" />}
              onClick={() =>
                askConfirm({
                  title: 'حذف سرنخ',
                  message: `«${lead.name}» به سطل بازیافت منتقل می‌شود.`,
                  confirmLabel: 'حذف',
                  tone: 'danger',
                  onConfirm: async () => {
                    await softDelete('leads', lead.id);
                    navigate('/leads');
                  },
                })
              }
            >
              حذف سرنخ
            </Button>
          </CardBody>
        </Card>
      </div>
    </div>
  );
}
