import type { Customer, FollowUp, ID, Interaction, InteractionChannel, Lead, LeadStatus } from '@/db/types';
import { LEAD_STATUS } from '@/domain/labels';
import { todayISO } from '@/lib/dates';
import { UserError } from '@/lib/errors';
import { isValidEmail } from '@/lib/text';
import { assert, db, logActivity, newId, now, optAmount, optDate, optText, optTime, requireDate, requireRef, requireText } from './base';

// ------------------------------------------------------------------ customers

export interface CustomerInput {
  fullName: string;
  mobile?: string;
  phone2?: string;
  businessName?: string;
  city?: string;
  instagram?: string;
  whatsapp?: string;
  email?: string;
  typeId?: ID | null;
  sourceChannelId?: ID | null;
  campaignId?: ID | null;
  notes?: string;
  lastContactDate?: string | null;
  /** convenience: schedules a follow-up on this date */
  nextFollowUpDate?: string | null;
}

async function validateCustomer(input: CustomerInput) {
  const d = db();
  const email = optText(input.email, 200);
  assert(!email || isValidEmail(email), 'ایمیل واردشده معتبر نیست.');
  const typeId = input.typeId ? input.typeId : null;
  if (typeId) {
    const c = await d.categories.get(typeId);
    assert(c && c.kind === 'customerType', 'نوع مشتری نامعتبر است.');
  }
  const sourceChannelId = input.sourceChannelId ? input.sourceChannelId : null;
  if (sourceChannelId) assert(await d.advertising_channels.get(sourceChannelId), 'منبع انتخاب‌شده وجود ندارد.');
  return {
    fullName: requireText(input.fullName, 'نام مشتری', 200),
    mobile: optText(input.mobile, 50),
    phone2: optText(input.phone2, 50),
    businessName: optText(input.businessName, 200),
    city: optText(input.city, 100),
    instagram: optText(input.instagram, 100),
    whatsapp: optText(input.whatsapp, 50),
    email,
    typeId,
    sourceChannelId,
    campaignId: await requireRef(d.advertising_campaigns, input.campaignId, 'کمپین'),
    notes: optText(input.notes),
    lastContactDate: optDate(input.lastContactDate, 'تاریخ آخرین تماس'),
  };
}

const CUSTOMER_TABLES = () => {
  const d = db();
  return [d.customers, d.categories, d.advertising_channels, d.advertising_campaigns, d.follow_ups, d.activity_log];
};

async function findDuplicateCustomer(mobile: string, exceptId?: ID) {
  if (!mobile) return null;
  const same = await db().customers.where('mobile').equals(mobile).toArray();
  return same.find((c) => c.id !== exceptId && !c.deletedAt) ?? null;
}

export async function createCustomer(input: CustomerInput, opts: { allowDuplicate?: boolean } = {}): Promise<Customer> {
  const d = db();
  return d.transaction('rw', CUSTOMER_TABLES(), async () => {
    const data = await validateCustomer(input);
    if (!opts.allowDuplicate) {
      const dup = await findDuplicateCustomer(data.mobile);
      if (dup) throw new UserError(`مشتری دیگری با همین شماره موبایل ثبت شده است: ${dup.fullName}`);
    }
    const ts = now();
    const c: Customer = { id: newId(), ...data, leadId: null, archivedAt: null, createdAt: ts, updatedAt: ts, deletedAt: null };
    await d.customers.add(c);
    await logActivity({ entityType: 'customer', entityId: c.id, action: 'created', message: 'مشتری ثبت شد', customerId: c.id });
    const next = optDate(input.nextFollowUpDate, 'تاریخ پیگیری');
    if (next) await insertFollowUp({ customerId: c.id, dueDate: next, reason: 'پیگیری مشتری' });
    return c;
  });
}

export async function updateCustomer(id: ID, input: CustomerInput): Promise<void> {
  const d = db();
  await d.transaction('rw', CUSTOMER_TABLES(), async () => {
    const existing = await d.customers.get(id);
    assert(existing && !existing.deletedAt, 'مشتری پیدا نشد.');
    const data = await validateCustomer(input);
    const dup = await findDuplicateCustomer(data.mobile, id);
    if (dup) throw new UserError(`مشتری دیگری با همین شماره موبایل ثبت شده است: ${dup.fullName}`);
    await d.customers.update(id, { ...data, updatedAt: now() });
    await logActivity({ entityType: 'customer', entityId: id, action: 'updated', message: 'اطلاعات مشتری ویرایش شد', customerId: id });
    const next = optDate(input.nextFollowUpDate, 'تاریخ پیگیری');
    if (next) {
      const active = (await d.follow_ups.where('customerId').equals(id).toArray()).filter(
        (f) => !f.deletedAt && (f.status === 'pending' || f.status === 'snoozed'),
      );
      if (!active.some((f) => f.dueDate === next)) await insertFollowUp({ customerId: id, dueDate: next, reason: 'پیگیری مشتری' });
    }
  });
}

export async function setCustomerArchived(id: ID, archived: boolean) {
  const d = db();
  await d.transaction('rw', [d.customers, d.activity_log], async () => {
    await d.customers.update(id, { archivedAt: archived ? now() : null, updatedAt: now() });
    await logActivity({
      entityType: 'customer',
      entityId: id,
      action: archived ? 'archived' : 'restored',
      message: archived ? 'مشتری بایگانی شد' : 'مشتری از بایگانی خارج شد',
      customerId: id,
    });
  });
}

// ------------------------------------------------------------------ interactions

export async function logInteraction(input: {
  customerId?: ID | null;
  leadId?: ID | null;
  date: string;
  channel: InteractionChannel;
  summary: string;
}): Promise<Interaction> {
  const d = db();
  return d.transaction('rw', [d.interactions, d.customers, d.leads, d.activity_log], async () => {
    assert(input.customerId || input.leadId, 'مشتری یا سرنخ مشخص نشده است.');
    const date = requireDate(input.date);
    const summary = requireText(input.summary, 'خلاصه ارتباط', 2000);
    const ts = now();
    const it: Interaction = {
      id: newId(),
      customerId: input.customerId ?? null,
      leadId: input.leadId ?? null,
      date,
      channel: input.channel,
      summary,
      createdAt: ts,
      updatedAt: ts,
      deletedAt: null,
    };
    await d.interactions.add(it);
    if (it.customerId) {
      const c = await d.customers.get(it.customerId);
      if (c && (!c.lastContactDate || c.lastContactDate < date)) await d.customers.update(c.id, { lastContactDate: date });
    }
    if (it.leadId) {
      const l = await d.leads.get(it.leadId);
      if (l) {
        const patch: Partial<Lead> = {};
        if (!l.lastContactDate || l.lastContactDate < date) patch.lastContactDate = date;
        if (l.status === 'new') patch.status = 'contacted';
        if (Object.keys(patch).length) await d.leads.update(l.id, { ...patch, updatedAt: now() });
      }
    }
    await logActivity({
      entityType: 'interaction',
      entityId: it.id,
      action: 'contact',
      message: `ارتباط ثبت شد: ${summary.slice(0, 80)}`,
      customerId: it.customerId,
      leadId: it.leadId,
    });
    return it;
  });
}

export async function deleteInteraction(id: ID) {
  await db().interactions.update(id, { deletedAt: now(), updatedAt: now() });
}

// ------------------------------------------------------------------ leads

export interface LeadInput {
  name: string;
  phone?: string;
  business?: string;
  requestedService?: string;
  estimatedValue?: number | null;
  sourceChannelId?: ID | null;
  campaignId?: ID | null;
  initialContactDate?: string;
  status?: LeadStatus;
  notes?: string;
  nextFollowUpDate?: string | null;
}

const LEAD_TABLES = () => {
  const d = db();
  return [d.leads, d.customers, d.advertising_channels, d.advertising_campaigns, d.follow_ups, d.interactions, d.activity_log, d.categories];
};

async function validateLead(input: LeadInput) {
  const d = db();
  const status = input.status ?? 'new';
  assert(status in LEAD_STATUS, 'وضعیت سرنخ نامعتبر است.');
  if (input.sourceChannelId) assert(await d.advertising_channels.get(input.sourceChannelId), 'منبع انتخاب‌شده وجود ندارد.');
  return {
    name: requireText(input.name, 'نام', 200),
    phone: optText(input.phone, 50),
    business: optText(input.business, 200),
    requestedService: optText(input.requestedService, 300),
    estimatedValue: optAmount(input.estimatedValue, 'ارزش تخمینی'),
    sourceChannelId: input.sourceChannelId || null,
    campaignId: await requireRef(d.advertising_campaigns, input.campaignId, 'کمپین'),
    initialContactDate: input.initialContactDate ? requireDate(input.initialContactDate, 'تاریخ اولین تماس') : todayISO(),
    status,
    notes: optText(input.notes),
  };
}

const CLOSED_FOR_FOLLOWUP: LeadStatus[] = ['won', 'lost', 'no_followup'];

async function cancelLeadFollowUps(leadId: ID) {
  const d = db();
  const list = await d.follow_ups.where('leadId').equals(leadId).toArray();
  for (const f of list) {
    if (f.deletedAt || !(f.status === 'pending' || f.status === 'snoozed')) continue;
    await d.follow_ups.update(f.id, { status: 'cancelled', updatedAt: now() });
  }
}

export async function createLead(input: LeadInput): Promise<Lead> {
  const d = db();
  return d.transaction('rw', LEAD_TABLES(), async () => {
    const data = await validateLead(input);
    const ts = now();
    const lead: Lead = {
      id: newId(),
      ...data,
      convertedCustomerId: null,
      convertedAt: null,
      lastContactDate: data.initialContactDate,
      createdAt: ts,
      updatedAt: ts,
      deletedAt: null,
    };
    await d.leads.add(lead);
    await logActivity({ entityType: 'lead', entityId: lead.id, action: 'created', message: 'سرنخ جدید ثبت شد', leadId: lead.id });
    const next = optDate(input.nextFollowUpDate, 'تاریخ پیگیری');
    if (next && !CLOSED_FOR_FOLLOWUP.includes(lead.status)) await insertFollowUp({ leadId: lead.id, dueDate: next, reason: 'پیگیری سرنخ' });
    return lead;
  });
}

export async function updateLead(id: ID, input: LeadInput): Promise<void> {
  const d = db();
  await d.transaction('rw', LEAD_TABLES(), async () => {
    const existing = await d.leads.get(id);
    assert(existing && !existing.deletedAt, 'سرنخ پیدا نشد.');
    const data = await validateLead(input);
    await d.leads.update(id, { ...data, updatedAt: now() });
    if (existing.status !== data.status) await afterLeadStatusChange(id, existing.status, data.status);
    const next = optDate(input.nextFollowUpDate, 'تاریخ پیگیری');
    if (next && !CLOSED_FOR_FOLLOWUP.includes(data.status)) {
      const active = (await d.follow_ups.where('leadId').equals(id).toArray()).filter(
        (f) => !f.deletedAt && (f.status === 'pending' || f.status === 'snoozed'),
      );
      if (!active.some((f) => f.dueDate === next)) await insertFollowUp({ leadId: id, dueDate: next, reason: 'پیگیری سرنخ' });
    }
  });
}

async function afterLeadStatusChange(id: ID, from: LeadStatus, to: LeadStatus) {
  // "no follow-up needed" / lost / won: stop generating follow-ups
  if (CLOSED_FOR_FOLLOWUP.includes(to)) await cancelLeadFollowUps(id);
  await logActivity({
    entityType: 'lead',
    entityId: id,
    action: 'status',
    message: `وضعیت سرنخ از «${LEAD_STATUS[from].label}» به «${LEAD_STATUS[to].label}» تغییر کرد`,
    leadId: id,
  });
}

export async function setLeadStatus(id: ID, status: LeadStatus) {
  const d = db();
  await d.transaction('rw', LEAD_TABLES(), async () => {
    const l = await d.leads.get(id);
    assert(l && !l.deletedAt, 'سرنخ پیدا نشد.');
    if (l.status === status) return;
    assert(!(l.convertedCustomerId && status !== 'won'), 'این سرنخ به مشتری تبدیل شده است؛ وضعیت آن قابل تغییر نیست.');
    await d.leads.update(id, { status, updatedAt: now() });
    await afterLeadStatusChange(id, l.status, status);
  });
}

/**
 * Converts a lead into a customer without re-entering information.
 * Copies contact data, carries the source channel & campaign (for marketing attribution),
 * moves active follow-ups and communication history to the new customer, and records the conversion date.
 */
export async function convertLeadToCustomer(leadId: ID, overrides: Partial<CustomerInput> = {}): Promise<Customer> {
  const d = db();
  return d.transaction('rw', LEAD_TABLES(), async () => {
    const lead = await d.leads.get(leadId);
    assert(lead && !lead.deletedAt, 'سرنخ پیدا نشد.');
    assert(!lead.convertedCustomerId, 'این سرنخ قبلاً به مشتری تبدیل شده است.');
    const data = await validateCustomer({
      fullName: lead.name,
      mobile: lead.phone,
      whatsapp: lead.phone,
      businessName: lead.business,
      sourceChannelId: lead.sourceChannelId,
      campaignId: lead.campaignId,
      notes: [lead.requestedService && `خدمت درخواستی: ${lead.requestedService}`, lead.notes].filter(Boolean).join('\n'),
      lastContactDate: lead.lastContactDate,
      ...overrides,
    });
    const ts = now();
    const customer: Customer = { id: newId(), ...data, leadId: lead.id, archivedAt: null, createdAt: ts, updatedAt: ts, deletedAt: null };
    await d.customers.add(customer);
    await d.leads.update(leadId, { status: 'won', convertedCustomerId: customer.id, convertedAt: ts, updatedAt: ts });
    // carry over active follow-ups & history
    for (const f of await d.follow_ups.where('leadId').equals(leadId).toArray()) {
      await d.follow_ups.update(f.id, { customerId: customer.id, updatedAt: ts });
    }
    for (const i of await d.interactions.where('leadId').equals(leadId).toArray()) {
      await d.interactions.update(i.id, { customerId: customer.id });
    }
    await logActivity({
      entityType: 'lead',
      entityId: leadId,
      action: 'converted',
      message: `سرنخ به مشتری تبدیل شد`,
      leadId,
      customerId: customer.id,
    });
    await logActivity({
      entityType: 'customer',
      entityId: customer.id,
      action: 'created',
      message: `مشتری از سرنخ «${lead.name}» ایجاد شد`,
      customerId: customer.id,
      leadId,
    });
    return customer;
  });
}

// ------------------------------------------------------------------ follow-ups

export interface FollowUpInput {
  customerId?: ID | null;
  leadId?: ID | null;
  dueDate: string;
  dueTime?: string | null;
  reason?: string;
  notes?: string;
}

async function insertFollowUp(input: FollowUpInput): Promise<FollowUp> {
  const d = db();
  assert(input.customerId || input.leadId, 'مشتری یا سرنخ را انتخاب کنید.');
  if (input.leadId) {
    const lead = await d.leads.get(input.leadId);
    assert(lead && !lead.deletedAt, 'سرنخ پیدا نشد.');
    assert(
      !['no_followup', 'lost'].includes(lead.status) || !!lead.convertedCustomerId,
      'این سرنخ در وضعیت «نیاز به پیگیری ندارد» یا «از دست رفته» است و پیگیری برای آن ثبت نمی‌شود.',
    );
  }
  if (input.customerId) {
    const c = await d.customers.get(input.customerId);
    assert(c && !c.deletedAt, 'مشتری پیدا نشد.');
  }
  const ts = now();
  const f: FollowUp = {
    id: newId(),
    customerId: input.customerId ?? null,
    leadId: input.leadId ?? null,
    dueDate: requireDate(input.dueDate, 'تاریخ پیگیری'),
    dueTime: optTime(input.dueTime),
    reason: optText(input.reason, 300),
    notes: optText(input.notes, 2000),
    status: 'pending',
    completedAt: null,
    result: '',
    createdAt: ts,
    updatedAt: ts,
    deletedAt: null,
  };
  await d.follow_ups.add(f);
  return f;
}

export async function createFollowUp(input: FollowUpInput): Promise<FollowUp> {
  const d = db();
  return d.transaction('rw', [d.follow_ups, d.leads, d.customers], () => insertFollowUp(input));
}

export async function updateFollowUp(id: ID, input: FollowUpInput) {
  const d = db();
  await d.follow_ups.update(id, {
    dueDate: requireDate(input.dueDate, 'تاریخ پیگیری'),
    dueTime: optTime(input.dueTime),
    reason: optText(input.reason, 300),
    notes: optText(input.notes, 2000),
    updatedAt: now(),
  });
}

/** Completes a follow-up, updates last-contact dates, and optionally schedules the next one. */
export async function completeFollowUp(id: ID, opts: { result?: string; nextDate?: string | null; nextReason?: string } = {}) {
  const d = db();
  return d.transaction('rw', [d.follow_ups, d.leads, d.customers, d.activity_log], async () => {
    const f = await d.follow_ups.get(id);
    assert(f && !f.deletedAt, 'پیگیری پیدا نشد.');
    const today = todayISO();
    await d.follow_ups.update(id, { status: 'done', completedAt: now(), result: optText(opts.result, 2000), updatedAt: now() });
    if (f.customerId) await d.customers.update(f.customerId, { lastContactDate: today });
    if (f.leadId) {
      const l = await d.leads.get(f.leadId);
      if (l) await d.leads.update(l.id, { lastContactDate: today, status: l.status === 'new' ? 'contacted' : l.status, updatedAt: now() });
    }
    await logActivity({
      entityType: 'follow_up',
      entityId: id,
      action: 'completed',
      message: `پیگیری انجام شد${opts.result ? `: ${opts.result.slice(0, 80)}` : ''}`,
      customerId: f.customerId,
      leadId: f.leadId,
    });
    if (opts.nextDate) {
      await insertFollowUp({ customerId: f.customerId, leadId: f.leadId, dueDate: opts.nextDate, reason: opts.nextReason ?? f.reason });
    }
  });
}

export async function snoozeFollowUp(id: ID, newDate: string) {
  await db().follow_ups.update(id, { dueDate: requireDate(newDate, 'تاریخ جدید'), status: 'snoozed', updatedAt: now() });
}

export async function cancelFollowUp(id: ID) {
  await db().follow_ups.update(id, { status: 'cancelled', updatedAt: now() });
}
