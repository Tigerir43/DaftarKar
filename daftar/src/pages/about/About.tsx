import { Link } from 'react-router';
import { ChevronLeft, ExternalLink, Globe, Info, ShieldCheck } from 'lucide-react';
import { DEVELOPER, displayAddress, officialSiteHref } from '@/app/developer';
import { useAppVersion } from '@/hooks/useAppVersion';
import { faDigits } from '@/lib/digits';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { KeyValue } from '@/components/ui/Display';
import { PageHeader } from '@/components/ui/Page';

const paragraph = 'text-[0.9375rem] leading-8 text-fg-muted';

/** Opens the developer's site in the phone's browser (Android: through the system bridge, see lifecycle.ts). */
function WebsiteLink({ href }: { href: string }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-line bg-surface px-4 text-sm font-medium text-primary-ink shadow-sm hover:border-line-strong hover:bg-surface-2"
    >
      <Globe className="size-4 shrink-0" aria-hidden />
      <span dir="ltr">{displayAddress(href)}</span>
      <ExternalLink className="size-3.5 shrink-0 opacity-70" aria-hidden />
      <span className="sr-only">(در مرورگر باز می‌شود)</span>
    </a>
  );
}

export default function About() {
  const version = useAppVersion();
  const site = officialSiteHref(DEVELOPER.website);
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="درباره دفتر کار" description="معرفی برنامه و توسعه‌دهنده" icon={<Info />} />
      <div className="space-y-5">
        <Card className="flex items-center gap-4 p-5">
          <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-indigo-500 to-violet-600 text-2xl font-black text-white shadow-sm" aria-hidden>
            د
          </span>
          <div className="min-w-0">
            <p className="text-lg font-bold">
              دفتر کار <span className="font-normal text-fg-subtle">|</span> <span dir="ltr">Daftar</span>
            </p>
            <p className="text-sm text-fg-muted">مدیریت کسب‌وکار شخصی</p>
            {version && (
              <p className="num mt-1 text-xs text-fg-subtle" data-testid="app-version">
                نسخه <span dir="ltr">{faDigits(version)}</span>
              </p>
            )}
          </div>
        </Card>

        <Card>
          <CardHeader title="دفتر کار چیست؟" />
          <CardBody>
            <p className={paragraph}>
              دفتر کار یک نرم‌افزار فارسی برای مدیریت امور مالی و فعالیت‌های روزمره کسب‌وکارهای شخصی است. امکانات آن شامل ثبت درآمد و هزینه، مدیریت مشتریان، پروژه‌ها، تسک‌ها، بدهی‌ها، مطالبات، یادآوری‌ها و فعالیت‌های رشد کسب‌وکار است.
            </p>
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="توسعه‌دهنده" />
          <CardBody className="space-y-4">
            <p className={paragraph}>
              این نرم‌افزار توسط <b className="font-semibold text-fg">{DEVELOPER.name} (<span dir="ltr">{DEVELOPER.latinName}</span>)</b> طراحی و توسعه داده شده است.
            </p>
            <dl className="divide-y divide-line border-y border-line">
              <KeyValue label="نام برنامه">
                دفتر کار | <span dir="ltr">Daftar</span>
              </KeyValue>
              {version && (
                <KeyValue label="نسخه">
                  <span className="num" dir="ltr">
                    {faDigits(version)}
                  </span>
                </KeyValue>
              )}
              <KeyValue label="توسعه‌دهنده">{DEVELOPER.name}</KeyValue>
            </dl>
            {site && (
              <div>
                <h3 className="mb-2 text-sm font-semibold">وب‌سایت رسمی</h3>
                <WebsiteLink href={site} />
              </div>
            )}
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="حریم خصوصی" icon={<ShieldCheck className="size-4" />} />
          <CardBody className="space-y-4">
            <p className={paragraph}>اطلاعات کسب‌وکار شما فقط روی همین دستگاه ذخیره می‌شود. برنامه حساب کاربری ندارد، اطلاعات شما را به هیچ سروری نمی‌فرستد و تبلیغ یا ابزار ردیابی ندارد.</p>
            <Link
              to="/privacy"
              className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-primary-soft px-4 text-sm font-medium text-primary-ink hover:brightness-95 dark:hover:brightness-125"
            >
              سیاست حریم خصوصی دفتر کار
              <ChevronLeft className="size-4" aria-hidden />
            </Link>
          </CardBody>
        </Card>
      </div>
    </div>
  );
}
