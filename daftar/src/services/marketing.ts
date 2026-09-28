import type { AdChannel, Campaign, CampaignStatus, ID } from '@/db/types';
import { CAMPAIGN_STATUS } from '@/domain/labels';
import { UserError } from '@/lib/errors';
import { assert, db, newId, now, optAmount, optDate, optText, requireText } from './base';

export interface ChannelInput {
  name: string;
  color?: string | null;
  isActive?: boolean;
  notes?: string;
}

export async function createChannel(input: ChannelInput): Promise<AdChannel> {
  const d = db();
  const name = requireText(input.name, 'نام کانال', 100);
  return d.transaction('rw', d.advertising_channels, async () => {
    assert(!(await d.advertising_channels.where('name').equals(name).first()), 'کانالی با این نام وجود دارد.');
    const ts = now();
    const c: AdChannel = {
      id: newId(),
      name,
      color: input.color ?? null,
      isActive: input.isActive ?? true,
      notes: optText(input.notes, 2000),
      order: await d.advertising_channels.count(),
      createdAt: ts,
      updatedAt: ts,
    };
    await d.advertising_channels.add(c);
    return c;
  });
}

export async function updateChannel(id: ID, input: ChannelInput) {
  const d = db();
  const name = requireText(input.name, 'نام کانال', 100);
  await d.transaction('rw', d.advertising_channels, async () => {
    const same = await d.advertising_channels.where('name').equals(name).first();
    assert(!same || same.id === id, 'کانالی با این نام وجود دارد.');
    await d.advertising_channels.update(id, { name, color: input.color ?? null, isActive: input.isActive ?? true, notes: optText(input.notes, 2000), updatedAt: now() });
  });
}

/** Channels referenced by campaigns, leads or customers cannot be deleted — deactivate instead. */
export async function deleteChannel(id: ID) {
  const d = db();
  await d.transaction('rw', [d.advertising_channels, d.advertising_campaigns, d.leads, d.customers], async () => {
    const used =
      (await d.advertising_campaigns.where('channelId').equals(id).count()) +
      (await d.leads.where('sourceChannelId').equals(id).count()) +
      (await d.customers.where('sourceChannelId').equals(id).count());
    if (used) throw new UserError('این کانال در کمپین‌ها، سرنخ‌ها یا مشتریان استفاده شده است. به جای حذف، آن را غیرفعال کنید.');
    await d.advertising_channels.delete(id);
  });
}

export interface CampaignInput {
  name: string;
  channelId?: ID | null;
  startDate?: string | null;
  endDate?: string | null;
  budget?: number | null;
  goal?: string;
  notes?: string;
  resultNotes?: string;
  status?: CampaignStatus;
}

async function validateCampaign(input: CampaignInput) {
  const status = input.status ?? 'active';
  assert(status in CAMPAIGN_STATUS, 'وضعیت کمپین نامعتبر است.');
  if (input.channelId) assert(await db().advertising_channels.get(input.channelId), 'کانال انتخاب‌شده وجود ندارد.');
  const startDate = optDate(input.startDate, 'تاریخ شروع');
  const endDate = optDate(input.endDate, 'تاریخ پایان');
  assert(!startDate || !endDate || endDate >= startDate, 'تاریخ پایان نمی‌تواند قبل از تاریخ شروع باشد.');
  return {
    name: requireText(input.name, 'نام کمپین', 200),
    channelId: input.channelId || null,
    startDate,
    endDate,
    budget: optAmount(input.budget, 'بودجه'),
    goal: optText(input.goal, 1000),
    notes: optText(input.notes),
    resultNotes: optText(input.resultNotes),
    status,
  };
}

export async function createCampaign(input: CampaignInput): Promise<Campaign> {
  const ts = now();
  const c: Campaign = { id: newId(), ...(await validateCampaign(input)), createdAt: ts, updatedAt: ts, deletedAt: null };
  await db().advertising_campaigns.add(c);
  return c;
}

export async function updateCampaign(id: ID, input: CampaignInput) {
  await db().advertising_campaigns.update(id, { ...(await validateCampaign(input)), updatedAt: now() });
}
