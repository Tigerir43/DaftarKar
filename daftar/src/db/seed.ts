/**
 * Realistic demo data. It is ONLY ever written into the separate demo database
 * (see db.ts → dbNameForMode) so it never mixes with the user's real data.
 * Dates are relative to "today" so every screen always has meaningful content.
 */
import { addDays, todayISO, type ISODate } from '@/lib/dates';
import { newId } from '@/lib/id';
import { createAccount, createTransaction } from '@/services/finance';
import { createInstallmentPlan, createObligation, payInstallment, recordObligationPayment } from '@/services/obligations';
import { convertLeadToCustomer, createCustomer, createFollowUp, createLead, logInteraction } from '@/services/crm';
import { addProjectNote, createProject, createTask } from '@/services/projects';
import { createReminder, setEntityReminder } from '@/services/reminders';
import { createGrowthActivity, createGrowthGoal } from '@/services/growth';
import { createCampaign } from '@/services/marketing';
import { createAiTool, createIdea, createNote } from '@/services/content';
import { ensureDefaults } from './defaults';
import type { DaftarDB } from './db';
import type { GrowthOccurrence } from './types';

export async function seedDemoData(db: DaftarDB, today: ISODate = todayISO()) {
  await ensureDefaults(db);
  const d = (n: number) => addDays(today, n);
  const cats = await db.categories.toArray();
  const cat = (kind: string, name: string) => cats.find((c) => c.kind === kind && c.name === name)?.id ?? null;
  const channels = await db.advertising_channels.toArray();
  const ch = (name: string) => channels.find((c) => c.name === name)?.id ?? null;
  const accounts = await db.accounts.toArray();
  const bank = accounts.find((a) => a.type === 'bank')!;
  const cash = accounts.find((a) => a.type === 'cash')!;
  await db.accounts.update(bank.id, { openingBalance: 32_000_000, name: 'حساب بانک ملت' });
  await db.accounts.update(cash.id, { openingBalance: 1_500_000 });
  const card = await createAccount({ name: 'کارت سامان', type: 'card', openingBalance: 6_500_000, description: 'کارت هزینه‌های روزمره' });
  const crypto = await createAccount({ name: 'کیف پول تتر', type: 'crypto', openingBalance: 4_000_000, description: 'پس‌انداز ارزی' });

  // ---- campaigns
  const divarCamp = await createCampaign({ name: 'آگهی دیوار — طراحی سایت', channelId: ch('دیوار'), startDate: d(-75), status: 'active', budget: 3_000_000, goal: 'جذب سفارش طراحی سایت از تهران' });
  const instaCamp = await createCampaign({ name: 'تبلیغ اینستاگرام پاییز', channelId: ch('اینستاگرام'), startDate: d(-30), endDate: d(15), status: 'active', budget: 5_000_000, goal: 'افزایش فالوور و درخواست مشاوره' });
  const googleCamp = await createCampaign({ name: 'گوگل ادز — خدمات سئو', channelId: ch('گوگل'), startDate: d(-100), endDate: d(-40), status: 'completed', budget: 4_000_000, goal: 'فروش پکیج سئو', resultNotes: 'دو مشتری سئو جذب شد' });

  // ---- customers
  const ali = await createCustomer({ fullName: 'علی رضایی', mobile: '09121234567', whatsapp: '09121234567', businessName: 'فروشگاه آنلاین رضایی', city: 'تهران', instagram: 'rezaei.shop', typeId: cat('customerType', 'مشتری ویژه'), sourceChannelId: ch('دیوار'), campaignId: divarCamp.id, email: 'ali@example.com' });
  const sara = await createCustomer({ fullName: 'سارا محمدی', mobile: '09351112233', whatsapp: '09351112233', businessName: 'کلینیک زیبایی رز', city: 'کرج', instagram: 'rose.clinic', typeId: cat('customerType', 'مشتری عادی'), sourceChannelId: ch('گوگل'), campaignId: googleCamp.id });
  const mohammad = await createCustomer({ fullName: 'محمد حسینی', mobile: '09128887766', businessName: 'شرکت ساختمانی حسینی', city: 'تهران', typeId: cat('customerType', 'شرکتی'), sourceChannelId: ch('معرفی') });
  const narges = await createCustomer({ fullName: 'نرگس کریمی', mobile: '09194445566', businessName: 'آموزشگاه زبان نوین', city: 'اصفهان', typeId: cat('customerType', 'مشتری عادی'), sourceChannelId: ch('اینستاگرام'), campaignId: instaCamp.id });
  const reza = await createCustomer({ fullName: 'رضا احمدی', mobile: '09367778899', businessName: 'کافه دنج', city: 'شیراز', typeId: cat('customerType', 'مشتری عادی'), sourceChannelId: ch('دیوار') });
  const maryam = await createCustomer({ fullName: 'مریم جعفری', mobile: '09905556677', whatsapp: '09905556677', businessName: 'بوتیک مریم', city: 'تهران', instagram: 'maryam.boutique', sourceChannelId: ch('اینستاگرام'), campaignId: instaCamp.id });
  const hamid = await createCustomer({ fullName: 'حمید نوری', mobile: '09123334455', businessName: 'دفتر وکالت نوری', city: 'تهران', typeId: cat('customerType', 'شرکتی'), sourceChannelId: ch('معرفی') });
  const backdate: [string, number][] = [
    [ali.id, -120],
    [sara.id, -95],
    [mohammad.id, -80],
    [narges.id, -25],
    [reza.id, -150],
    [maryam.id, -12],
    [hamid.id, -200],
  ];
  for (const [id, n] of backdate) await db.customers.update(id, { createdAt: new Date(d(n) + 'T10:00:00').toISOString(), lastContactDate: d(Math.max(n, -20)) });

  // ---- projects
  const pShop = await createProject({ name: 'طراحی سایت فروشگاهی رضایی', customerId: ali.id, serviceTypeId: cat('project', 'طراحی سایت'), startDate: d(-40), deadline: d(2), contractValue: 45_000_000, budget: 8_000_000, status: 'active', priority: 'high', description: 'فروشگاه ووکامرس با درگاه پرداخت و پنل مدیریت محصولات', progressMode: 'tasks' });
  const pSeo = await createProject({ name: 'سئو ماهانه کلینیک رز', customerId: sara.id, serviceTypeId: cat('project', 'سئو'), startDate: d(-60), deadline: d(12), contractValue: 18_000_000, status: 'active', priority: 'medium', progressMode: 'manual', progress: 55 });
  const pCorp = await createProject({ name: 'وب‌سایت شرکتی حسینی', customerId: mohammad.id, serviceTypeId: cat('project', 'طراحی سایت'), startDate: d(-50), deadline: d(-3), contractValue: 30_000_000, budget: 5_000_000, status: 'waiting_customer', priority: 'urgent', description: 'منتظر ارسال محتوای صفحات و تصاویر پروژه‌ها از طرف مشتری', progressMode: 'tasks' });
  const pLogo = await createProject({ name: 'طراحی لوگو و منو کافه دنج', customerId: reza.id, serviceTypeId: cat('project', 'طراحی گرافیک'), startDate: d(-140), deadline: d(-120), contractValue: 6_000_000, status: 'completed', priority: 'low', progressMode: 'manual', progress: 100 });
  const pApp = await createProject({ name: 'سامانه رزرو آموزشگاه نوین', customerId: narges.id, serviceTypeId: cat('project', 'طراحی سایت'), deadline: d(40), contractValue: 60_000_000, status: 'negotiation', priority: 'medium', progressMode: 'tasks' });
  const pInsta = await createProject({ name: 'مدیریت اینستاگرام بوتیک مریم', customerId: maryam.id, serviceTypeId: cat('project', 'تولید محتوا'), startDate: d(-10), deadline: d(6), contractValue: 12_000_000, status: 'active', priority: 'high', progressMode: 'manual', progress: 30 });
  const pLaw = await createProject({ name: 'پشتیبانی سالانه سایت دفتر وکالت', customerId: hamid.id, serviceTypeId: cat('project', 'پشتیبانی'), startDate: d(-190), deadline: d(-100), contractValue: 9_000_000, status: 'completed', priority: 'low', progressMode: 'manual', progress: 100 });
  await setEntityReminder('project', pShop.id, `موعد تحویل: ${pShop.name}`, pShop.deadline, 5, 'high');
  await addProjectNote(pShop.id, 'درگاه پرداخت زرین‌پال تأیید شد. کلید API از مشتری گرفته شود.');
  await addProjectNote(pCorp.id, 'مشتری قول داده تا آخر هفته محتوا را بفرستد.');

  // ---- transactions (income)
  const inc = cat('income', 'پروژه و خدمات');
  const incomes: [number, number, string, string | null, string | null, string][] = [
    [-120, 6_000_000, bank.id, reza.id, pLogo.id, 'تسویه طراحی لوگو کافه دنج'],
    [-110, 9_000_000, bank.id, hamid.id, pLaw.id, 'قرارداد پشتیبانی سالانه'],
    [-58, 9_000_000, bank.id, sara.id, pSeo.id, 'پیش‌پرداخت سئو — دو ماه اول'],
    [-38, 20_000_000, bank.id, ali.id, pShop.id, 'پیش‌پرداخت ۴۵٪ طراحی فروشگاه'],
    [-45, 15_000_000, bank.id, mohammad.id, pCorp.id, 'قسط اول وب‌سایت شرکتی'],
    [-9, 4_000_000, card.id, maryam.id, pInsta.id, 'پیش‌پرداخت مدیریت اینستاگرام'],
    [-4, 3_500_000, bank.id, null, null, 'مشاوره کسب‌وکار آنلاین — یک جلسه'],
    [-70, 2_800_000, cash.id, null, null, 'فروش قالب آماده'],
  ];
  for (const [n, amount, acc, cust, proj, desc] of incomes) {
    await createTransaction({ type: 'income', amount, date: d(n), accountId: acc, categoryId: desc.includes('مشاوره') ? cat('income', 'مشاوره') : desc.includes('قالب') ? cat('income', 'فروش محصول') : inc, customerId: cust, projectId: proj, description: desc });
  }

  // ---- expenses
  const ex = (name: string) => cat('expense', name);
  const expenses: [number, number, string, string | null, string, string | null, string | null][] = [
    [-2, 850_000, card.id, ex('ابزار هوش مصنوعی'), 'اشتراک ماهانه ابزار هوش مصنوعی', null, null],
    [-33, 850_000, card.id, ex('ابزار هوش مصنوعی'), 'اشتراک ماهانه ابزار هوش مصنوعی', null, null],
    [-6, 1_200_000, bank.id, ex('هاست'), 'تمدید هاست فروشگاه رضایی', null, pShop.id],
    [-15, 450_000, card.id, ex('دامنه'), 'ثبت دامنه ir کافه', null, null],
    [-20, 680_000, card.id, ex('اینترنت'), 'بسته اینترنت ماهانه', null, null],
    [-50, 680_000, card.id, ex('اینترنت'), 'بسته اینترنت ماهانه', null, null],
    [-3, 1_500_000, card.id, ex('تبلیغات'), 'شارژ تبلیغات اینستاگرام', instaCamp.id, null],
    [-18, 1_500_000, card.id, ex('تبلیغات'), 'شارژ تبلیغات اینستاگرام', instaCamp.id, null],
    [-1, 250_000, cash.id, ex('تبلیغات'), 'نردبان آگهی دیوار', divarCamp.id, null],
    [-12, 250_000, cash.id, ex('تبلیغات'), 'نردبان آگهی دیوار', divarCamp.id, null],
    [-70, 600_000, cash.id, ex('تبلیغات'), 'ثبت آگهی دیوار', divarCamp.id, null],
    [-90, 2_400_000, bank.id, ex('تبلیغات'), 'بودجه گوگل ادز', googleCamp.id, null],
    [-60, 1_400_000, bank.id, ex('تبلیغات'), 'بودجه گوگل ادز', googleCamp.id, null],
    [-25, 3_000_000, bank.id, ex('دستمزد'), 'دستمزد طراح گرافیک همکار', null, pShop.id],
    [-8, 950_000, cash.id, ex('رفت‌وآمد'), 'رفت‌وآمد جلسات مشتری', null, null],
    [-40, 2_200_000, bank.id, ex('نرم‌افزار'), 'لایسنس قالب و افزونه ووکامرس', null, pShop.id],
    [-28, 1_800_000, bank.id, ex('آموزش'), 'دوره آموزشی سئو پیشرفته', null, null],
    [-85, 4_500_000, bank.id, ex('تجهیزات'), 'مانیتور دوم', null, null],
    [-11, 700_000, bank.id, ex('سرور'), 'سرور مجازی تست', null, null],
  ];
  for (const [n, amount, acc, category, desc, camp, proj] of expenses) {
    await createTransaction({ type: 'expense', amount, date: d(n), accountId: acc, categoryId: category, description: desc, campaignId: camp, projectId: proj });
  }
  await createTransaction({ type: 'transfer', amount: 5_000_000, date: d(-7), accountId: bank.id, toAccountId: card.id, description: 'شارژ کارت برای هزینه‌های ماه' });
  await createTransaction({ type: 'transfer', amount: 2_000_000, date: d(-30), accountId: bank.id, toAccountId: crypto.id, description: 'تبدیل به تتر برای پس‌انداز' });

  // ---- receivables & payables
  const recCorp = await createObligation({ direction: 'receivable', title: 'باقیمانده وب‌سایت شرکتی', counterpartyName: mohammad.fullName, customerId: mohammad.id, projectId: pCorp.id, amount: 15_000_000, dueDate: d(-3) });
  await recordObligationPayment(recCorp.id, { amount: 5_000_000, date: d(-1), accountId: bank.id, categoryId: inc });
  await createObligation({ direction: 'receivable', title: 'تسویه نهایی فروشگاه', counterpartyName: ali.fullName, customerId: ali.id, projectId: pShop.id, amount: 25_000_000, dueDate: d(10) });
  await createObligation({ direction: 'receivable', title: 'قرض دوستانه', counterpartyName: 'کامران (دوست)', amount: 2_000_000, dueDate: d(20) });
  const payNima = await createObligation({ direction: 'payable', title: 'دستمزد طراحی بنرها', counterpartyName: 'نیما (طراح همکار)', projectId: pInsta.id, amount: 3_000_000, dueDate: d(2) });
  await setEntityReminder('obligation', payNima.id, 'پرداخت دستمزد نیما', payNima.dueDate, 1, 'high');
  await createObligation({ direction: 'payable', title: 'تمدید سالانه سرور', counterpartyName: 'شرکت میزبانی ابری', amount: 4_800_000, dueDate: d(5) });

  // ---- installments
  const laptop = await createInstallmentPlan({ direction: 'payable', title: 'اقساط خرید لپ‌تاپ', counterpartyName: 'فروشگاه دیجیتال', totalAmount: 36_000_000, count: 12, firstDueDate: d(-118), recurrence: 'monthly' });
  const lInsts = (await db.installments.where('planId').equals(laptop.id).sortBy('seq')).filter((i) => i.dueDate < today);
  for (const inst of lInsts.slice(0, Math.max(0, lInsts.length - 1))) await payInstallment(inst.id, { amount: inst.amount, date: inst.dueDate, accountId: bank.id, categoryId: ex('تجهیزات') });
  const schoolPlan = await createInstallmentPlan({ direction: 'receivable', title: 'اقساط پروژه طراحی لوگو', counterpartyName: reza.fullName, customerId: reza.id, totalAmount: 4_500_000, count: 3, firstDueDate: d(-25), recurrence: 'monthly' });
  const sInsts = await db.installments.where('planId').equals(schoolPlan.id).sortBy('seq');
  await payInstallment(sInsts[0].id, { amount: sInsts[0].amount, date: d(-24), accountId: cash.id, categoryId: inc });

  // ---- tasks
  const tasks: [string, string | null, number | null, 'low' | 'medium' | 'high' | 'urgent', 'todo' | 'in_progress' | 'done', string | null][] = [
    ['اتصال درگاه پرداخت فروشگاه', pShop.id, 0, 'urgent', 'in_progress', '10:00'],
    ['بارگذاری ۵۰ محصول اولیه', pShop.id, 1, 'high', 'todo', null],
    ['تست نهایی و تحویل فروشگاه', pShop.id, 2, 'high', 'todo', null],
    ['طراحی صفحه اصلی فروشگاه', pShop.id, -10, 'medium', 'done', null],
    ['راه‌اندازی قالب و افزونه‌ها', pShop.id, -20, 'medium', 'done', null],
    ['پیگیری ارسال محتوا از آقای حسینی', pCorp.id, -2, 'urgent', 'todo', null],
    ['طراحی صفحات خدمات شرکت', pCorp.id, -5, 'high', 'in_progress', null],
    ['پیکربندی سرور ایمیل شرکتی', pCorp.id, -15, 'medium', 'done', null],
    ['گزارش ماهانه سئو کلینیک', pSeo.id, 0, 'medium', 'todo', '16:00'],
    ['تحقیق کلمات کلیدی جدید', pSeo.id, 4, 'low', 'todo', null],
    ['تقویم محتوایی هفته بعد بوتیک', pInsta.id, 0, 'high', 'todo', null],
    ['طراحی ۶ پست کاروسل', pInsta.id, 3, 'medium', 'todo', null],
    ['ارسال پیش‌فاکتور سامانه رزرو', pApp.id, 1, 'high', 'todo', null],
    ['تمدید بیمه تأمین اجتماعی', null, -1, 'medium', 'todo', null],
    ['به‌روزرسانی نمونه‌کارهای سایت شخصی', null, 7, 'low', 'todo', null],
    ['مرتب‌کردن فاکتورهای ماه قبل', null, null, 'low', 'todo', null],
  ];
  for (const [title, projectId, n, priority, status, dueTime] of tasks) {
    await createTask({ title, projectId, dueDate: n == null ? null : d(n), priority, status, dueTime, categoryId: cat('task', projectId ? 'اجرایی' : 'اداری') });
  }

  // ---- leads
  const l1 = await createLead({ name: 'پریسا صادقی', phone: '09381239876', business: 'سالن زیبایی پریسا', requestedService: 'طراحی سایت نوبت‌دهی', estimatedValue: 25_000_000, sourceChannelId: ch('اینستاگرام'), campaignId: instaCamp.id, initialContactDate: d(-2), status: 'new', nextFollowUpDate: d(0) });
  await createLead({ name: 'کیوان مرادی', phone: '09129871234', business: 'فروشگاه لوازم ورزشی', requestedService: 'فروشگاه اینترنتی', estimatedValue: 40_000_000, sourceChannelId: ch('دیوار'), campaignId: divarCamp.id, initialContactDate: d(-6), status: 'negotiating', nextFollowUpDate: d(-1) });
  await createLead({ name: 'شیما رستمی', phone: '09153334422', business: 'دفتر معماری رستمی', requestedService: 'سئو و تولید محتوا', estimatedValue: 15_000_000, sourceChannelId: ch('گوگل'), initialContactDate: d(-10), status: 'waiting', nextFollowUpDate: d(3) });
  const l4 = await createLead({ name: 'بهرام شریفی', phone: '09107776655', business: 'رستوران شریفی', requestedService: 'منوی دیجیتال', estimatedValue: 5_000_000, sourceChannelId: ch('دیوار'), campaignId: divarCamp.id, initialContactDate: d(-20), status: 'contacted' });
  await createLead({ name: 'الهام نیک‌نام', phone: '09335554433', business: 'فروشگاه صنایع دستی', requestedService: 'طراحی لوگو', estimatedValue: 4_000_000, sourceChannelId: ch('تلگرام'), initialContactDate: d(-35), status: 'lost', notes: 'بودجه کافی نداشت' });
  await createLead({ name: 'امید کاظمی', phone: '09198765432', requestedService: 'سوال عمومی درباره قیمت', sourceChannelId: ch('سایر'), initialContactDate: d(-15), status: 'no_followup' });
  await createLead({ name: 'فرزانه قاسمی', phone: '09364442211', business: 'مزون قاسمی', requestedService: 'مدیریت اینستاگرام', estimatedValue: 10_000_000, sourceChannelId: ch('اینستاگرام'), campaignId: instaCamp.id, initialContactDate: d(-1), status: 'new', nextFollowUpDate: d(1) });
  await logInteraction({ leadId: l4.id, date: d(-18), channel: 'call', summary: 'نمونه‌کارها ارسال شد، قرار شد بعد از عید تصمیم بگیرد' });
  await logInteraction({ leadId: l1.id, date: d(-2), channel: 'instagram', summary: 'در دایرکت قیمت طراحی سایت را پرسید' });
  const converted = await createLead({ name: 'کاوه یزدانی', phone: '09126665544', business: 'آژانس املاک یزدانی', requestedService: 'سایت آگهی املاک', estimatedValue: 35_000_000, sourceChannelId: ch('دیوار'), campaignId: divarCamp.id, initialContactDate: d(-30), status: 'negotiating' });
  const kaveh = await convertLeadToCustomer(converted.id);

  // ---- follow-ups & interactions for customers
  await createFollowUp({ customerId: mohammad.id, dueDate: d(0), reason: 'پیگیری ارسال محتوا و تسویه' });
  await createFollowUp({ customerId: reza.id, dueDate: d(-2), reason: 'پیشنهاد طراحی سایت برای کافه' });
  await createFollowUp({ customerId: hamid.id, dueDate: d(4), reason: 'تمدید قرارداد پشتیبانی' });
  await createFollowUp({ customerId: kaveh.id, dueDate: d(2), reason: 'ارسال قرارداد', dueTime: '11:00' });
  await logInteraction({ customerId: ali.id, date: d(-3), channel: 'call', summary: 'درباره زمان تحویل و درگاه پرداخت صحبت شد' });
  await logInteraction({ customerId: mohammad.id, date: d(-6), channel: 'whatsapp', summary: 'یادآوری ارسال محتوای صفحات' });
  await logInteraction({ customerId: sara.id, date: d(-14), channel: 'meeting', summary: 'جلسه بررسی گزارش سئو ماه قبل' });

  // ---- growth activities with history
  const g = (name: string) => cat('growth', name);
  const acts = await Promise.all([
    createGrowthActivity({ title: 'انتشار پست اینستاگرام', categoryId: g('شبکه‌های اجتماعی'), frequency: 'every_2_days', nextDueDate: d(0), priority: 'high', description: 'نمونه‌کار یا نکته آموزشی' }),
    createGrowthActivity({ title: 'انتشار استوری', categoryId: g('شبکه‌های اجتماعی'), frequency: 'daily', nextDueDate: d(0), priority: 'medium' }),
    createGrowthActivity({ title: 'نردبان کردن آگهی دیوار', categoryId: g('آگهی و تبلیغات'), frequency: 'every_3_days', nextDueDate: d(-1), priority: 'medium' }),
    createGrowthActivity({ title: 'تماس با یک مشتری قدیمی', categoryId: g('ارتباط با مشتری'), frequency: 'weekly', nextDueDate: d(1), priority: 'high' }),
    createGrowthActivity({ title: 'بررسی رقبا', categoryId: g('تحقیق و بررسی'), frequency: 'biweekly', nextDueDate: d(5), priority: 'low' }),
    createGrowthActivity({ title: 'بررسی SEO سایت شخصی', categoryId: g('سئو'), frequency: 'monthly', nextDueDate: d(9), priority: 'medium' }),
    createGrowthActivity({ title: 'تولید محتوای وبلاگ', categoryId: g('تولید محتوا'), frequency: 'weekly', nextDueDate: d(-2), priority: 'medium' }),
    createGrowthActivity({ title: 'پیگیری سرنخ‌های باز', categoryId: g('فروش'), frequency: 'every_2_days', nextDueDate: d(0), priority: 'high' }),
  ]);
  const occ: GrowthOccurrence[] = [];
  const ts = new Date().toISOString();
  const history: [number, number][] = [
    [0, 2],
    [1, 1],
    [2, 3],
    [3, 7],
    [6, 7],
    [7, 2],
  ];
  for (const [idx, step] of history) {
    for (let k = step, i = 0; k <= 90; k += step, i++) {
      const due = d(-k);
      const status = (i + idx) % 5 === 3 ? 'missed' : (i + idx) % 7 === 5 ? 'skipped' : 'done';
      occ.push({ id: newId(), activityId: acts[idx].id, dueDate: due, status, completedAt: status === 'done' ? ts : null, resolvedOn: due, note: '', createdAt: ts, updatedAt: ts });
    }
  }
  await db.growth_occurrences.bulkAdd(occ);
  await createGrowthGoal({ title: 'جذب ۵ مشتری جدید در این فصل', targetValue: 5, currentValue: 2, unit: 'مشتری', dueDate: d(60) });
  await createGrowthGoal({ title: 'رسیدن به ۳۰۰۰ فالوور اینستاگرام', targetValue: 3000, currentValue: 2140, unit: 'فالوور', dueDate: d(90) });

  // ---- reminders
  await createReminder({ title: 'تمدید دامنه سایت شخصی', date: d(4), priority: 'high', notes: 'دامنه در ایرنیک' });
  await createReminder({ title: 'ارسال اظهارنامه مالیاتی', date: d(14), priority: 'urgent' });
  await createReminder({ title: 'بک‌آپ گرفتن از اطلاعات دفتر کار', date: d(0), time: '18:00', repeat: 'weekly', priority: 'medium' });
  await createReminder({ title: 'تماس با حسابدار', date: d(1), time: '10:30', priority: 'medium' });

  // ---- ideas
  const aiCat = (name: string) => cat('aiTool', name);
  await createIdea({ title: 'پکیج آماده سایت برای کافه‌ها و رستوران‌ها', description: 'قالب آماده با منوی دیجیتال و رزرو میز با قیمت ثابت', categoryId: cat('idea', 'خدمت جدید'), priority: 'high', status: 'researching', potentialCost: 5_000_000, potentialRevenue: 60_000_000 });
  await createIdea({ title: 'دوره آموزشی ساخت فروشگاه اینترنتی', categoryId: cat('idea', 'محصول جدید'), priority: 'medium', status: 'idea', potentialRevenue: 40_000_000 });
  await createIdea({ title: 'قرارداد پشتیبانی ماهانه برای همه مشتریان قبلی', categoryId: cat('idea', 'خدمت جدید'), priority: 'high', status: 'planned', plannedDate: d(14), potentialRevenue: 24_000_000 });
  await createIdea({ title: 'اتوماسیون ارسال فاکتور با تلگرام', categoryId: cat('idea', 'بهبود فرایند'), priority: 'low', status: 'idea' });
  await createIdea({ title: 'همکاری با آژانس‌های تبلیغاتی', categoryId: cat('idea', 'بازاریابی'), priority: 'medium', status: 'rejected', notes: 'حاشیه سود پایین' });

  // ---- AI tools (demo only — the real directory starts empty and is fully user-managed)
  const tools: [string, string, string, string, 'free' | 'freemium' | 'paid', boolean, number | null, string[]][] = [
    ['ChatGPT', 'https://chat.openai.com', 'متن', 'نوشتن متن، ایده‌پردازی و پاسخ به سؤال', 'freemium', true, 5, ['نویسندگی', 'ایده']],
    ['Claude', 'https://claude.ai', 'متن', 'نوشتن و ویرایش متن‌های طولانی و برنامه‌نویسی', 'freemium', true, 5, ['نویسندگی', 'کدنویسی']],
    ['Midjourney', 'https://www.midjourney.com', 'تصویر', 'ساخت تصویر از روی متن برای پست‌ها', 'paid', false, 4, ['تصویر', 'اینستاگرام']],
    ['Perplexity', 'https://www.perplexity.ai', 'پژوهش', 'جستجوی هوشمند با ذکر منبع', 'freemium', false, 4, ['تحقیق']],
    ['Canva', 'https://www.canva.com', 'طراحی', 'طراحی سریع پست و بنر با قالب آماده', 'freemium', true, 4, ['طراحی', 'اینستاگرام']],
    ['ElevenLabs', 'https://elevenlabs.io', 'صدا', 'تبدیل متن به گفتار طبیعی', 'freemium', false, null, ['صدا', 'ویدیو']],
    ['Cursor', 'https://www.cursor.com', 'برنامه‌نویسی', 'ویرایشگر کد با دستیار هوشمند', 'freemium', false, 5, ['کدنویسی']],
    ['Runway', 'https://runwayml.com', 'ویدیو', 'ساخت و ویرایش ویدیو با هوش مصنوعی', 'paid', false, 3, ['ویدیو']],
  ];
  for (const [name, url, category, what, pricing, fav, rating, tags] of tools) {
    await createAiTool({ name, url, categoryId: aiCat(category), whatItDoes: what, pricingType: pricing, favorite: fav, rating, tags });
  }

  // ---- notes
  await createNote({ title: 'قیمت‌گذاری خدمات ۱۴۰۵', content: 'طراحی سایت شرکتی: از ۲۵ میلیون\nفروشگاه اینترنتی: از ۴۰ میلیون\nسئو ماهانه: ۹ میلیون\nمدیریت اینستاگرام: ۱۲ میلیون', pinned: true, categoryId: cat('note', 'عمومی'), tags: ['قیمت', 'فروش'] });
  await createNote({ title: 'صورت‌جلسه با آقای رضایی', content: 'درگاه زرین‌پال، ۳ روش ارسال، امکان کد تخفیف. تحویل تا آخر ماه.', customerId: ali.id, projectId: pShop.id, categoryId: cat('note', 'جلسه'), tags: ['جلسه'] });
  await createNote({ title: 'چک‌لیست تحویل پروژه', content: '۱. بکاپ کامل\n۲. تغییر رمزها\n۳. آموزش پنل\n۴. ارسال فاکتور نهایی\n۵. درخواست نظر و معرفی', pinned: true, categoryId: cat('note', 'آموزشی'), tags: ['فرایند'] });
  await createNote({ title: 'ایده‌های محتوای اینستاگرام', content: 'قبل و بعد سایت‌ها، نکات سئو محلی، معرفی ابزارهای رایگان', categoryId: cat('note', 'عمومی'), tags: ['محتوا'] });

  await db.app_settings.update('app', { onboardingDismissed: true });
}
