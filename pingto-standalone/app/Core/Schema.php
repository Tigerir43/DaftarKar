<?php

declare(strict_types=1);

namespace App\Core;

/**
 * Settings schema — single source of truth for admin forms, validation and
 * defaults (ported from the WordPress theme's options panel).
 *
 * Field types: heading, text, textarea, url, email, image, color, checkbox,
 * select, number, css, code, badge, repeater.
 */
final class Schema
{
    private static ?array $groups = null;

    public static function icons(): array
    {
        return [
            'bolt' => 'صاعقه (سرعت)', 'layers' => 'لایه‌ها (بسته‌ها)', 'wifi' => 'وای‌فای (اتصال)', 'signal' => 'سیگنال',
            'activity' => 'نمودار نوسان', 'gamepad' => 'دسته بازی', 'infinity' => 'بی‌نهایت', 'shield' => 'سپر امنیت',
            'gift' => 'هدیه', 'route' => 'مسیر', 'split' => 'انشعاب مسیر', 'server' => 'سرور', 'globe' => 'کره زمین',
            'lock' => 'قفل', 'badge' => 'نشان رسمی', 'refresh' => 'به‌روزرسانی', 'download' => 'دانلود', 'user-plus' => 'ثبت‌نام',
            'sliders' => 'تنظیمات', 'rocket' => 'موشک', 'headset' => 'هدست / پشتیبانی', 'clock' => 'ساعت', 'cpu' => 'پردازنده',
            'trophy' => 'جام', 'star' => 'ستاره', 'check-circle' => 'تیک',
        ];
    }

    public static function tones(): array
    {
        return ['blue' => 'آبی', 'cyan' => 'فیروزه‌ای', 'purple' => 'بنفش', 'green' => 'سبز', 'orange' => 'نارنجی', 'pink' => 'صورتی'];
    }

    public static function flags(): array
    {
        return ['de' => 'آلمان', 'nl' => 'هلند', 'fr' => 'فرانسه', 'tr' => 'ترکیه', 'sg' => 'سنگاپور', 'ae' => 'امارات', 'gb' => 'انگلستان', 'us' => 'آمریکا', 'se' => 'سوئد', 'fi' => 'فنلاند', 'ir' => 'ایران'];
    }

    private static function card(bool $tone = true): array
    {
        $f = [
            'icon'  => ['type' => 'select', 'label' => 'آیکون', 'choices' => self::icons(), 'default' => 'bolt'],
            'tone'  => ['type' => 'select', 'label' => 'رنگ آیکون', 'choices' => self::tones(), 'default' => 'blue'],
            'title' => ['type' => 'text', 'label' => 'عنوان'],
            'text'  => ['type' => 'textarea', 'label' => 'توضیح', 'rows' => 2],
        ];
        if (!$tone) {
            unset($f['tone']);
        }
        return $f;
    }

    private static function toggle(string $label, string $default = '1'): array
    {
        return ['type' => 'checkbox', 'label' => $label, 'default' => $default];
    }

    /**
     * Admin pages → tabs → fields.
     *
     * @return array<string, array<string, array{title:string, fields:array}>>
     */
    public static function groups(): array
    {
        if (self::$groups !== null) {
            return self::$groups;
        }

        self::$groups = [
            /* ============================================================ Website settings */
            'site' => [
                'general' => ['title' => 'عمومی و برند', 'fields' => [
                    '_h1'             => ['type' => 'heading', 'label' => 'اطلاعات سایت'],
                    'site_name'       => ['type' => 'text', 'label' => 'نام سایت', 'required' => true, 'max' => 60, 'desc' => 'در هدر، فوتر، عنوان صفحات، Open Graph و اسکیما استفاده می‌شود.', 'default' => 'پینگتو'],
                    'site_tagline'    => ['type' => 'text', 'label' => 'شعار سایت', 'max' => 120, 'desc' => 'عنوان صفحه اصلی: «نام سایت | شعار».', 'default' => 'اتصال پایدارتر، تجربه بهتر در بازی'],
                    'site_title'      => ['type' => 'text', 'label' => 'عنوان سفارشی صفحه اصلی (اختیاری)', 'desc' => 'خالی = «نام سایت | شعار». می‌توانید از {site_name} استفاده کنید.', 'default' => ''],
                    'title_separator' => ['type' => 'text', 'label' => 'جداکننده عنوان صفحات', 'default' => '|'],
                    '_h2'             => ['type' => 'heading', 'label' => 'برند و لوگو'],
                    'logo'            => ['type' => 'image', 'label' => 'لوگو', 'desc' => 'اگر خالی باشد، لوگوی پیش‌فرض پینگتو (نماد + متن) نمایش داده می‌شود. PNG یا WebP شفاف.', 'default' => ''],
                    'logo_text'       => ['type' => 'text', 'label' => 'متن کنار نماد لوگو (اختیاری)', 'desc' => 'خالی = نام سایت. فقط وقتی تصویر لوگو بارگذاری نشده نمایش داده می‌شود.', 'default' => ''],
                    'logo_height'     => ['type' => 'number', 'label' => 'ارتفاع لوگو (پیکسل)', 'default' => 40, 'min' => 20, 'max' => 120],
                    'favicon'         => ['type' => 'image', 'label' => 'فاوآیکون', 'desc' => 'تصویر مربع PNG (حداقل ۱۸۰×۱۸۰) یا ICO. خالی = نماد پیش‌فرض پینگتو.', 'default' => '', 'ico' => true],
                    '_h3'             => ['type' => 'heading', 'label' => 'رنگ‌های برند'],
                    'color_primary'   => ['type' => 'color', 'label' => 'رنگ اصلی (آبی الکتریکی)', 'default' => '#1f6bff'],
                    'color_accent'    => ['type' => 'color', 'label' => 'رنگ تأکیدی (فیروزه‌ای)', 'default' => '#27c6ff'],
                    'color_success'   => ['type' => 'color', 'label' => 'رنگ موفقیت (سبز)', 'default' => '#1ed67e'],
                    'color_danger'    => ['type' => 'color', 'label' => 'رنگ هشدار (قرمز)', 'default' => '#ff4760'],
                    'color_bg'        => ['type' => 'color', 'label' => 'رنگ پس‌زمینه (سرمه‌ای تیره)', 'default' => '#050a18'],
                    'color_surface'   => ['type' => 'color', 'label' => 'رنگ کارت‌ها', 'default' => '#0b152f'],
                    'color_text'      => ['type' => 'color', 'label' => 'رنگ متن', 'default' => '#edf2ff'],
                    'color_muted'     => ['type' => 'color', 'label' => 'رنگ متن ثانویه', 'default' => '#8e9cc0'],
                    '_h4'             => ['type' => 'heading', 'label' => 'تایپوگرافی و ظاهر'],
                    'font_family'     => ['type' => 'select', 'label' => 'فونت', 'choices' => ['vazirmatn' => 'وزیرمتن (داخلی، پیشنهادی)', 'system' => 'فونت سیستم (سریع‌ترین)'], 'default' => 'vazirmatn'],
                    'font_size_base'  => ['type' => 'number', 'label' => 'اندازه پایه فونت (پیکسل)', 'default' => 16, 'min' => 13, 'max' => 20],
                    'heading_weight'  => ['type' => 'select', 'label' => 'ضخامت تیترها', 'choices' => ['700' => 'ضخیم (700)', '800' => 'خیلی ضخیم (800)', '900' => 'سیاه (900)'], 'default' => '800'],
                    'header_sticky'   => self::toggle('هدر چسبان (ثابت هنگام اسکرول)'),
                    'animations'      => self::toggle('انیمیشن‌های ورود بخش‌ها (در حالت «کاهش حرکت» سیستم خودکار خاموش می‌شود)'),
                    'preload_font'    => self::toggle('پیش‌بارگذاری فونت اصلی'),
                ]],
                'buttons' => ['title' => 'دکمه‌ها و منو', 'fields' => [
                    '_h1'                  => ['type' => 'heading', 'label' => 'دکمه دانلود اصلی'],
                    'download_label'       => ['type' => 'text', 'label' => 'متن دکمه دانلود', 'default' => 'دانلود پینگتو'],
                    'download_new_tab'     => self::toggle('باز شدن لینک دانلود در زبانه جدید', '0'),
                    '_h2'                  => ['type' => 'heading', 'label' => 'دکمه هدر'],
                    'header_cta_label'     => ['type' => 'text', 'label' => 'متن دکمه هدر', 'default' => 'دانلود پینگتو'],
                    'header_cta_url'       => ['type' => 'url', 'label' => 'لینک دکمه هدر', 'desc' => 'خالی = لینک دانلود نسخه فعلی', 'default' => ''],
                    '_h3'                  => ['type' => 'heading', 'label' => 'دکمه دوم هیرو'],
                    'hero_secondary_show'  => self::toggle('نمایش دکمه دوم در هیرو', '0'),
                    'hero_secondary_label' => ['type' => 'text', 'label' => 'متن دکمه دوم', 'default' => 'مشاهده ویژگی‌ها'],
                    'hero_secondary_url'   => ['type' => 'url', 'label' => 'لینک دکمه دوم', 'default' => '#features'],
                    '_h4'                  => ['type' => 'heading', 'label' => 'راهنما و تماس'],
                    'guide_label'          => ['type' => 'text', 'label' => 'متن دکمه راهنمای نصب', 'default' => 'راهنمای نصب'],
                    'guide_url'            => ['type' => 'url', 'label' => 'لینک راهنمای نصب', 'default' => '{download}'],
                    'contact_label'        => ['type' => 'text', 'label' => 'متن دکمه تماس با پشتیبانی', 'default' => 'تماس با پشتیبانی'],
                    'contact_url'          => ['type' => 'url', 'label' => 'لینک تماس با پشتیبانی', 'default' => '#contact'],
                    'mobile_sticky_cta'    => self::toggle('نوار دانلود چسبان در موبایل'),
                    '_h5'                  => ['type' => 'heading', 'label' => 'منوی اصلی'],
                    'menu_items'           => ['type' => 'repeater', 'label' => 'آیتم‌های منو', 'desc' => 'میان‌برها: {home} {tutorials} {download} {games} و لنگرهای #features #faq ...', 'title_field' => 'label', 'add_label' => 'افزودن آیتم', 'fields' => [
                        'label' => ['type' => 'text', 'label' => 'عنوان'],
                        'url'   => ['type' => 'url', 'label' => 'لینک'],
                    ], 'default' => [
                        ['label' => 'صفحه اصلی', 'url' => '{home}'],
                        ['label' => 'ویژگی‌ها', 'url' => '#features'],
                        ['label' => 'نحوه کار', 'url' => '#how'],
                        ['label' => 'آموزش', 'url' => '{tutorials}'],
                        ['label' => 'دانلود', 'url' => '{download}'],
                        ['label' => 'سوالات متداول', 'url' => '#faq'],
                    ]],
                ]],
                'contact' => ['title' => 'تماس و شبکه‌های اجتماعی', 'fields' => [
                    'contact_title'    => ['type' => 'text', 'label' => 'عنوان ستون تماس', 'default' => 'تماس با ما'],
                    'contact_email'    => ['type' => 'email', 'label' => 'ایمیل', 'default' => ''],
                    'contact_phone'    => ['type' => 'text', 'label' => 'تلفن', 'default' => ''],
                    'contact_telegram' => ['type' => 'url', 'label' => 'پشتیبانی تلگرام', 'default' => ''],
                    'contact_hours'    => ['type' => 'text', 'label' => 'ساعات پاسخ‌گویی', 'default' => ''],
                    'contact_address'  => ['type' => 'text', 'label' => 'آدرس (اختیاری)', 'default' => ''],
                    'socials'          => ['type' => 'repeater', 'label' => 'لینک‌های اجتماعی', 'title_field' => 'network', 'add_label' => 'افزودن شبکه', 'fields' => [
                        'network' => ['type' => 'select', 'label' => 'شبکه', 'choices' => social_choices(), 'default' => 'telegram'],
                        'url'     => ['type' => 'url', 'label' => 'آدرس'],
                    ], 'default' => []],
                ]],
                'footer' => ['title' => 'فوتر و نماد اعتماد', 'fields' => [
                    'footer_about'   => ['type' => 'textarea', 'label' => 'درباره پینگتو', 'default' => 'پینگتو نرم‌افزار بهینه‌سازی اتصال اینترنت برای بازی‌های آنلاین است؛ با تمرکز بر کاهش جیتر و پکت لاست برای تجربه‌ای پایدارتر.'],
                    'footer_columns' => ['type' => 'repeater', 'label' => 'ستون‌های لینک', 'title_field' => 'title', 'add_label' => 'افزودن ستون', 'fields' => [
                        'title' => ['type' => 'text', 'label' => 'عنوان ستون'],
                        'links' => ['type' => 'textarea', 'label' => 'لینک‌ها (هر خط: عنوان|آدرس)', 'rows' => 5],
                    ], 'default' => [
                        ['title' => 'دسترسی سریع', 'links' => "صفحه اصلی|#top\nویژگی‌ها|#features\nنحوه کار|#how\nسوالات متداول|#faq"],
                        ['title' => 'پشتیبانی', 'links' => "دانلود نرم‌افزار|{download}\nآموزش‌ها|{tutorials}\nبازی‌های سازگار|{games}\nتماس با ما|#contact"],
                    ]],
                    '_h1'            => ['type' => 'heading', 'label' => 'نمادهای اعتماد'],
                    'enamad_code'    => ['type' => 'badge', 'label' => 'کد نماد اعتماد الکترونیکی (اینماد)', 'desc' => 'کد HTML دریافتی از اینماد (قالب لینک/تصویر یا iframe). کد به‌صورت امن پاک‌سازی می‌شود: اسکریپت و رویدادها حذف و فقط منابع https از دامنه‌های مجاز پذیرفته می‌شوند.', 'default' => ''],
                    'badges_code'    => ['type' => 'badge', 'label' => 'نمادهای دیگر (ساماندهی، اتحادیه و ...)', 'default' => ''],
                    'copyright'      => ['type' => 'text', 'label' => 'متن کپی‌رایت', 'desc' => '{year} سال میلادی و {jyear} سال شمسی', 'default' => '© {jyear} — تمامی حقوق این وب‌سایت متعلق به پینگتو است.'],
                    'show_credit'    => self::toggle('نمایش اعتبار طراح (Sora Digital)'),
                ]],
                'advanced' => ['title' => 'پیشرفته', 'fields' => [
                    'custom_css'  => ['type' => 'css', 'label' => 'CSS سفارشی', 'default' => ''],
                    'header_code' => ['type' => 'code', 'label' => 'کد اختصاصی head (آنالیتیکس / تأیید مالکیت)', 'desc' => 'اسکریپت‌های درون‌خطی به‌طور خودکار به CSP اضافه می‌شوند؛ دامنه اسکریپت‌های خارجی را در «امنیت» مجاز کنید.', 'default' => ''],
                    'footer_code' => ['type' => 'code', 'label' => 'کد اختصاصی انتهای body', 'default' => ''],
                ]],
            ],

            /* ============================================================ Homepage editor */
            'home' => [
                'sections' => ['title' => 'بخش‌ها', 'fields' => [
                    'show_hero'     => self::toggle('هیرو'),
                    'show_features' => self::toggle('کارت‌های ویژگی'),
                    'show_compare'  => self::toggle('مقایسه قبل / بعد'),
                    'show_how'      => self::toggle('پینگتو چگونه کار می‌کند'),
                    'show_network'  => self::toggle('شبکه سرورها'),
                    'show_app'      => self::toggle('محیط نرم‌افزار'),
                    'show_games'    => self::toggle('بازی‌های سازگار'),
                    'show_download' => self::toggle('بخش دانلود'),
                    'show_trust'    => self::toggle('اعتماد و امنیت'),
                    'show_faq'      => self::toggle('سوالات متداول'),
                ]],
                'hero' => ['title' => 'هیرو', 'fields' => [
                    'hero_badge'         => ['type' => 'text', 'label' => 'برچسب بالای تیتر', 'default' => 'کاهش جیتر و پکت لاست برای گیمرها'],
                    'hero_title_1'       => ['type' => 'text', 'label' => 'تیتر — خط اول', 'default' => 'اتصال پایدارتر،'],
                    'hero_title_2'       => ['type' => 'text', 'label' => 'تیتر — خط دوم (رنگی)', 'default' => 'تجربه بهتر در بازی'],
                    'hero_text'          => ['type' => 'textarea', 'label' => 'متن توضیحی', 'default' => 'پینگتو با بهینه‌سازی مسیر اتصال، پیش از هر چیز جیتر و پکت لاست را کاهش می‌دهد تا بازی شما بدون لگ ناگهانی و قطع‌ووصل، پایدار و روان اجرا شود. کاهش پینگ هم در بسیاری از مسیرها به‌عنوان مزیت جانبی به دست می‌آید.'],
                    'hero_highlights'    => ['type' => 'textarea', 'label' => 'مزیت‌های کلیدی (هر خط یک مورد، به ترتیب اهمیت)', 'desc' => 'آخرین خط کم‌رنگ‌تر و به‌عنوان مزیت جانبی نمایش داده می‌شود.', 'default' => "کاهش جیتر\nکاهش پکت لاست\nاتصال پایدار\nتجربه بهتر بازی\nپینگ کمتر"],
                    'hero_note_windows'  => ['type' => 'text', 'label' => 'یادداشت نسخه ویندوز', 'default' => 'نسخه ویندوز'],
                    'hero_note_trial'    => ['type' => 'text', 'label' => 'یادداشت اشتراک رایگان', 'default' => '۲ روز اشتراک رایگان برای کاربران جدید'],
                    'hero_image'         => ['type' => 'image', 'label' => 'تصویر هیرو (اختیاری)', 'desc' => 'جایگزین تصویرسازی پیش‌فرض (مانیتورهای قبل/بعد). ابعاد پیشنهادی ۱۲۰۰×۸۰۰.', 'default' => ''],
                    'hero_overlays'      => self::toggle('نمایش کارت‌های قبل/بعد روی تصویر'),
                    'hero_before_label'  => ['type' => 'text', 'label' => 'عنوان «قبل»', 'default' => 'قبل از پینگتو'],
                    'hero_before_stats'  => ['type' => 'textarea', 'label' => 'آمار «قبل» (هر خط: عنوان|مقدار)', 'default' => "Jitter|45 ms\nPacket Loss|5%\nPing|120 ms"],
                    'hero_before_status' => ['type' => 'text', 'label' => 'وضعیت «قبل»', 'default' => 'اتصال ناپایدار'],
                    'hero_after_label'   => ['type' => 'text', 'label' => 'عنوان «بعد»', 'default' => 'بعد از پینگتو'],
                    'hero_after_stats'   => ['type' => 'textarea', 'label' => 'آمار «بعد» (هر خط: عنوان|مقدار)', 'default' => "Jitter|3 ms\nPacket Loss|0%\nPing|28 ms"],
                    'hero_after_status'  => ['type' => 'text', 'label' => 'وضعیت «بعد»', 'default' => 'بازی پایدار'],
                ]],
                'features' => ['title' => 'ویژگی‌ها', 'fields' => [
                    'features_title' => ['type' => 'text', 'label' => 'عنوان بخش (اختیاری)', 'default' => ''],
                    'features_text'  => ['type' => 'textarea', 'label' => 'توضیح بخش (اختیاری)', 'default' => ''],
                    'features'       => ['type' => 'repeater', 'label' => 'کارت‌ها', 'title_field' => 'title', 'add_label' => 'افزودن کارت', 'fields' => self::card(), 'default' => [
                        ['icon' => 'activity', 'tone' => 'purple', 'title' => 'کاهش جیتر', 'text' => 'اتصال یکنواخت و بدون نوسان'],
                        ['icon' => 'layers', 'tone' => 'green', 'title' => 'کاهش Packet Loss', 'text' => 'بدون قطع‌ووصل وسط مسابقه'],
                        ['icon' => 'wifi', 'tone' => 'cyan', 'title' => 'اتصال پایدار', 'text' => 'مسیر بهینه تا سرور بازی'],
                        ['icon' => 'gamepad', 'tone' => 'blue', 'title' => 'بهبود تجربه بازی', 'text' => 'گیم‌پلی روان‌تر و دقیق‌تر'],
                        ['icon' => 'bolt', 'tone' => 'orange', 'title' => 'پینگ کمتر', 'text' => 'به‌عنوان مزیت جانبی مسیر بهینه'],
                        ['icon' => 'gift', 'tone' => 'green', 'title' => '۲ روز اشتراک رایگان', 'text' => 'برای کاربران جدید'],
                    ]],
                ]],
                'compare' => ['title' => 'قبل / بعد', 'fields' => [
                    'compare_eyebrow' => ['type' => 'text', 'label' => 'برچسب', 'default' => 'چرا پایداری مهم‌تر از پینگ است؟'],
                    'compare_title'   => ['type' => 'text', 'label' => 'عنوان', 'default' => 'تمرکز پینگتو روی پایداری است، نه فقط عدد پینگ'],
                    'compare_text'    => ['type' => 'textarea', 'label' => 'متن', 'default' => 'لگ‌های ناگهانی، تیرهایی که ثبت نمی‌شوند و پرش کاراکترها معمولاً نتیجه جیتر بالا و از دست رفتن بسته‌ها هستند، نه صرفاً پینگ زیاد. پینگتو ابتدا نوسان اتصال و پکت لاست را کنترل می‌کند و کاهش پینگ را به‌عنوان یک مزیت جانبی به همراه دارد.'],
                    'compare_points'  => ['type' => 'textarea', 'label' => 'نکات (هر خط یک مورد)', 'default' => "کاهش چشمگیر جیتر و نوسان پینگ\nحذف قطع‌ووصل و پرش در بازی\nثبت دقیق‌تر شلیک‌ها و حرکات\nکاهش پینگ به‌عنوان مزیت جانبی"],
                    'compare_note'    => ['type' => 'text', 'label' => 'پانویس', 'default' => '* اعداد نمونه هستند و بسته به اینترنت، موقعیت و سرور بازی متفاوت خواهند بود.'],
                    'compare_items'   => ['type' => 'repeater', 'label' => 'شاخص‌ها', 'title_field' => 'label', 'add_label' => 'افزودن شاخص', 'fields' => [
                        'label'      => ['type' => 'text', 'label' => 'عنوان شاخص'],
                        'hint'       => ['type' => 'text', 'label' => 'توضیح کوتاه'],
                        'before'     => ['type' => 'text', 'label' => 'مقدار قبل'],
                        'after'      => ['type' => 'text', 'label' => 'مقدار بعد'],
                        'before_pct' => ['type' => 'number', 'label' => 'طول نوار قبل (٪)', 'min' => 0, 'max' => 100, 'default' => 80],
                        'after_pct'  => ['type' => 'number', 'label' => 'طول نوار بعد (٪)', 'min' => 0, 'max' => 100, 'default' => 10],
                        'secondary'  => ['type' => 'checkbox', 'label' => 'مزیت جانبی (نمایش کم‌رنگ‌تر)', 'default' => '0'],
                    ], 'default' => [
                        ['label' => 'جیتر (Jitter)', 'hint' => 'نوسان تأخیر؛ عامل اصلی لگ‌های ناگهانی', 'before' => '45 ms', 'after' => '3 ms', 'before_pct' => 88, 'after_pct' => 7, 'secondary' => '0'],
                        ['label' => 'پکت لاست (Packet Loss)', 'hint' => 'بسته‌های گم‌شده؛ عامل پرش و قطعی', 'before' => '5%', 'after' => '0%', 'before_pct' => 72, 'after_pct' => 2, 'secondary' => '0'],
                        ['label' => 'قطعی در هر ساعت', 'hint' => 'تعداد قطع‌ووصل‌های محسوس', 'before' => '6', 'after' => '0', 'before_pct' => 60, 'after_pct' => 2, 'secondary' => '0'],
                        ['label' => 'پینگ (Ping)', 'hint' => 'تأخیر رفت‌وبرگشت؛ مزیت جانبی', 'before' => '120 ms', 'after' => '28 ms', 'before_pct' => 80, 'after_pct' => 20, 'secondary' => '1'],
                    ]],
                ]],
                'how' => ['title' => 'نحوه کار', 'fields' => [
                    'how_eyebrow' => ['type' => 'text', 'label' => 'برچسب', 'default' => 'فناوری مسیریابی هوشمند'],
                    'how_title'   => ['type' => 'text', 'label' => 'عنوان', 'default' => 'پینگتو چگونه کار می‌کند؟'],
                    'how_text'    => ['type' => 'textarea', 'label' => 'متن', 'default' => 'پینگتو با استفاده از مسیرهای بهینه و سرورهای اختصاصی، مسیری پایدار و کم‌نوسان بین شما و سرور بازی ایجاد می‌کند تا جیتر و پکت لاست کاهش یابد و در نهایت پینگ هم بهبود پیدا کند.'],
                    'how_pillars' => ['type' => 'repeater', 'label' => 'مراحل فنی', 'title_field' => 'title', 'add_label' => 'افزودن مرحله', 'fields' => self::card(false), 'default' => [
                        ['icon' => 'server', 'title' => 'اتصال به سرور بهینه', 'text' => 'انتخاب بهترین مسیر'],
                        ['icon' => 'split', 'title' => 'بهینه‌سازی مسیر', 'text' => 'کاهش جیتر و پکت لاست'],
                        ['icon' => 'gamepad', 'title' => 'تجربه بهتر در بازی', 'text' => 'اتصال پایدار و روان'],
                    ]],
                    '_h1'         => ['type' => 'heading', 'label' => 'مراحل شروع کار'],
                    'steps_title' => ['type' => 'text', 'label' => 'عنوان مراحل شروع', 'default' => 'شروع کار با پینگتو در ۵ قدم'],
                    'steps_text'  => ['type' => 'text', 'label' => 'توضیح مراحل شروع', 'default' => 'ثبت‌نام، خرید و مدیریت اشتراک همه داخل نرم‌افزار انجام می‌شود.'],
                    'steps'       => ['type' => 'repeater', 'label' => 'مراحل شروع', 'title_field' => 'title', 'add_label' => 'افزودن مرحله', 'fields' => self::card(false), 'default' => [
                        ['icon' => 'download', 'title' => 'نصب نرم‌افزار', 'text' => 'پینگتو را دانلود و در چند ثانیه روی ویندوز نصب کنید.'],
                        ['icon' => 'user-plus', 'title' => 'ساخت حساب کاربری', 'text' => 'داخل خود برنامه ثبت‌نام کنید؛ نیازی به ثبت‌نام در سایت نیست.'],
                        ['icon' => 'gift', 'title' => 'دریافت اشتراک رایگان', 'text' => '۲ روز اشتراک رایگان به‌صورت خودکار برایتان فعال می‌شود.'],
                        ['icon' => 'globe', 'title' => 'انتخاب بازی و سرور', 'text' => 'بازی و بهترین سرور را از فهرست انتخاب کنید.'],
                        ['icon' => 'rocket', 'title' => 'لذت از اتصال بهینه', 'text' => 'با اتصال پایدار، بدون لگ و قطعی بازی کنید.'],
                    ]],
                ]],
                'network' => ['title' => 'شبکه سرورها', 'fields' => [
                    'network_eyebrow' => ['type' => 'text', 'label' => 'برچسب', 'default' => 'شبکه سرورهای پینگتو'],
                    'network_title'   => ['type' => 'text', 'label' => 'عنوان', 'default' => 'مسیر اختصاصی از ایران تا سرور بازی'],
                    'network_text'    => ['type' => 'textarea', 'label' => 'متن', 'default' => 'ترافیک بازی شما به‌جای عبور از مسیرهای شلوغ و پرنوسان اینترنت عمومی، از طریق نزدیک‌ترین سرور پینگتو و روی مسیرهای پایش‌شده به دیتاسنتر بازی می‌رسد. سامانه مسیریابی، کیفیت هر مسیر را به‌طور مداوم اندازه می‌گیرد و در صورت افزایش جیتر یا پکت لاست، مسیر بهتر را جایگزین می‌کند.'],
                    'network_points'  => ['type' => 'textarea', 'label' => 'نکات (هر خط یک مورد)', 'default' => "پایش لحظه‌ای کیفیت مسیرها\nتغییر خودکار مسیر هنگام بروز نوسان\nعبور فقط ترافیک بازی از شبکه پینگتو"],
                    'map_label_user'  => ['type' => 'text', 'label' => 'برچسب نقشه — کاربر', 'default' => 'شما'],
                    'map_labels'      => ['type' => 'text', 'label' => 'برچسب‌های نقشه (با کاما: اروپا، آمریکا، آسیا)', 'default' => 'اروپا، آمریکا، آسیا'],
                    'network_stats'   => ['type' => 'repeater', 'label' => 'آمار شبکه', 'title_field' => 'label', 'add_label' => 'افزودن آمار', 'fields' => [
                        'value' => ['type' => 'text', 'label' => 'مقدار'],
                        'label' => ['type' => 'text', 'label' => 'عنوان'],
                    ], 'default' => [
                        ['value' => '۵+', 'label' => 'لوکیشن سرور'],
                        ['value' => '۲۴/۷', 'label' => 'پایش مسیرها'],
                        ['value' => 'خودکار', 'label' => 'انتخاب بهترین مسیر'],
                    ]],
                    'network_servers' => ['type' => 'repeater', 'label' => 'لوکیشن‌ها', 'title_field' => 'name', 'add_label' => 'افزودن لوکیشن', 'fields' => [
                        'flag' => ['type' => 'select', 'label' => 'پرچم', 'choices' => self::flags(), 'default' => 'de'],
                        'name' => ['type' => 'text', 'label' => 'نام'],
                        'note' => ['type' => 'text', 'label' => 'توضیح'],
                    ], 'default' => [
                        ['flag' => 'de', 'name' => 'آلمان — فرانکفورت', 'note' => 'سرورهای اروپایی بازی‌ها'],
                        ['flag' => 'nl', 'name' => 'هلند — آمستردام', 'note' => 'مسیر پایدار به اروپای غربی'],
                        ['flag' => 'fr', 'name' => 'فرانسه — پاریس', 'note' => 'دیتاسنترهای EU West'],
                        ['flag' => 'tr', 'name' => 'ترکیه — استانبول', 'note' => 'نزدیک‌ترین مسیر به منطقه'],
                        ['flag' => 'sg', 'name' => 'سنگاپور', 'note' => 'سرورهای آسیایی'],
                    ]],
                ]],
                'app' => ['title' => 'محیط نرم‌افزار', 'fields' => [
                    'app_eyebrow' => ['type' => 'text', 'label' => 'برچسب', 'default' => 'رابط کاربری پینگتو'],
                    'app_title'   => ['type' => 'text', 'label' => 'عنوان', 'default' => 'محیط ساده و حرفه‌ای'],
                    'app_text'    => ['type' => 'textarea', 'label' => 'متن', 'default' => 'با چند کلیک ساده به بهترین سرور متصل شوید. پینگتو با رابط کاربری ساده و کاربردی، مناسب همه کاربران است؛ از گیمرهای تازه‌کار تا بازیکنان حرفه‌ای.'],
                    'app_points'  => ['type' => 'textarea', 'label' => 'ویژگی‌ها (هر خط یک مورد)', 'default' => "اتصال با یک کلیک\nنمایش لحظه‌ای جیتر، پکت لاست و پینگ\nانتخاب خودکار بهترین سرور برای هر بازی\nخرید و تمدید اشتراک داخل برنامه"],
                    'app_image'   => ['type' => 'image', 'label' => 'اسکرین‌شات نرم‌افزار (اختیاری)', 'desc' => 'جایگزین پیش‌نمایش ساخته‌شده با کد می‌شود.', 'default' => ''],
                ]],
                'games' => ['title' => 'بازی‌ها', 'fields' => [
                    'games_title' => ['type' => 'text', 'label' => 'عنوان بخش', 'default' => 'بازی بدون مرز، در کنار شما'],
                    'games_more'  => ['type' => 'text', 'label' => 'متن «بازی‌های بیشتر»', 'default' => 'و بسیاری بازی‌های دیگر ...'],
                ]],
                'download' => ['title' => 'دانلود', 'fields' => [
                    'download_eyebrow' => ['type' => 'text', 'label' => 'برچسب', 'default' => 'دانلود رایگان'],
                    'download_title'   => ['type' => 'text', 'label' => 'عنوان', 'default' => 'همین حالا پینگتو را دانلود کنید'],
                    'download_text'    => ['type' => 'textarea', 'label' => 'متن', 'default' => 'نرم‌افزار را نصب کنید، داخل برنامه حساب بسازید و ۲ روز اشتراک رایگان هدیه بگیرید.'],
                    'download_points'  => ['type' => 'textarea', 'label' => 'نکات (هر خط یک مورد)', 'default' => "کاهش جیتر و پکت لاست\nنسخه رسمی ویندوز\n۲ روز اشتراک رایگان"],
                ]],
                'trust' => ['title' => 'اعتماد', 'fields' => [
                    'trust_eyebrow' => ['type' => 'text', 'label' => 'برچسب', 'default' => 'اعتماد و امنیت'],
                    'trust_title'   => ['type' => 'text', 'label' => 'عنوان', 'default' => 'با خیال راحت بازی کنید'],
                    'trust_text'    => ['type' => 'textarea', 'label' => 'متن', 'default' => 'پینگتو یک نرم‌افزار رسمی و تجاری است که با تمرکز بر امنیت، شفافیت و پشتیبانی مستمر توسعه داده می‌شود.'],
                    'trust_items'   => ['type' => 'repeater', 'label' => 'موارد', 'title_field' => 'title', 'add_label' => 'افزودن مورد', 'fields' => self::card(), 'default' => [
                        ['icon' => 'lock', 'tone' => 'blue', 'title' => 'پرداخت امن', 'text' => 'خرید اشتراک از طریق درگاه‌های معتبر بانکی و داخل خود نرم‌افزار.'],
                        ['icon' => 'badge', 'tone' => 'green', 'title' => 'نرم‌افزار رسمی', 'text' => 'نسخه رسمی و امن، مستقیماً از وب‌سایت پینگتو.'],
                        ['icon' => 'infinity', 'tone' => 'cyan', 'title' => 'بدون محدودیت حجم', 'text' => 'هر چقدر بازی کنید، محدودیتی در مصرف ترافیک ندارید.'],
                        ['icon' => 'refresh', 'tone' => 'purple', 'title' => 'به‌روزرسانی مداوم', 'text' => 'افزودن سرورها، بازی‌ها و بهینه‌سازی‌های جدید به‌صورت منظم.'],
                    ]],
                ]],
                'faq' => ['title' => 'سوالات متداول', 'fields' => [
                    'faq_eyebrow'       => ['type' => 'text', 'label' => 'برچسب', 'default' => 'پاسخ به سوالات شما'],
                    'faq_title'         => ['type' => 'text', 'label' => 'عنوان', 'default' => 'سوالات متداول'],
                    'faq_text'          => ['type' => 'textarea', 'label' => 'متن', 'default' => 'پاسخ رایج‌ترین پرسش‌ها درباره پینگتو را اینجا ببینید.'],
                    'faq_contact_title' => ['type' => 'text', 'label' => 'عنوان کارت تماس', 'default' => 'پاسخ سوالتان را پیدا نکردید؟'],
                    'faq_contact_text'  => ['type' => 'textarea', 'label' => 'متن کارت تماس', 'default' => 'تیم پشتیبانی پینگتو آماده پاسخ‌گویی به شماست.'],
                ]],
            ],

            /* ============================================================ Download page */
            'downloadpage' => [
                'page' => ['title' => 'صفحه دانلود', 'fields' => [
                    'dl_page_title'    => ['type' => 'text', 'label' => 'عنوان صفحه دانلود', 'default' => 'دانلود پینگتو برای ویندوز'],
                    'dl_page_text'     => ['type' => 'textarea', 'label' => 'توضیح زیر عنوان', 'default' => 'آخرین نسخه رسمی پینگتو را دانلود کنید و با اتصال پایدارتر بازی کنید.'],
                    'download_os'      => ['type' => 'text', 'label' => 'سیستم‌عامل', 'default' => 'ویندوز ۱۰ و ۱۱ (۶۴ بیتی)'],
                    'dl_requirements'  => ['type' => 'textarea', 'label' => 'حداقل سیستم مورد نیاز (هر خط: عنوان|مقدار)', 'default' => "سیستم‌عامل|Windows 10 / 11 — 64-bit\nپردازنده|دو هسته‌ای یا بالاتر\nحافظه رم|۲ گیگابایت\nفضای خالی|۲۰۰ مگابایت\nاینترنت|اتصال فعال اینترنت\nدسترسی|اجرای نصب‌کننده با دسترسی Administrator"],
                    'dl_guide_title'   => ['type' => 'text', 'label' => 'عنوان راهنمای نصب', 'default' => 'راهنمای نصب گام‌به‌گام'],
                    'dl_guide'         => ['type' => 'textarea', 'label' => 'مراحل نصب (هر خط یک مرحله)', 'rows' => 7, 'default' => "فایل نصبی را از دکمه دانلود همین صفحه دریافت کنید.\nروی فایل دانلودشده دوبار کلیک کنید و در صورت نمایش پیام ویندوز، «Yes» را بزنید.\nمراحل نصب را دنبال کرده و در پایان روی «Finish» کلیک کنید.\nپینگتو را اجرا کنید و داخل برنامه حساب کاربری بسازید.\nاشتراک رایگان ۲ روزه به‌صورت خودکار فعال می‌شود؛ بازی و سرور را انتخاب کرده و متصل شوید."],
                    'dl_note'          => ['type' => 'textarea', 'label' => 'نکته پایانی', 'default' => 'اگر آنتی‌ویروس شما هشدار نادرست نمایش داد، فقط فایل نصبی رسمی را از همین صفحه دریافت کنید و آن را به فهرست استثنا اضافه نمایید.'],
                ]],
            ],

            /* ============================================================ SEO */
            'seo' => [
                'meta' => ['title' => 'متا و شبکه‌های اجتماعی', 'fields' => [
                    'meta_description' => ['type' => 'textarea', 'label' => 'توضیحات متا صفحه اصلی', 'desc' => 'حداکثر ۱۶۰ کاراکتر پیشنهاد می‌شود. خالی = متن هیرو.', 'default' => 'پینگتو نرم‌افزار بهینه‌سازی اتصال برای گیمرهای ایرانی؛ کاهش جیتر و پکت لاست، اتصال پایدارتر و تجربه بهتر در بازی‌های آنلاین. ۲ روز اشتراک رایگان.'],
                    'meta_keywords'    => ['type' => 'text', 'label' => 'کلمات کلیدی (اختیاری)', 'default' => 'کاهش پینگ, کاهش جیتر, پکت لاست, بهینه ساز اینترنت بازی, پینگتو'],
                    'og_image'         => ['type' => 'image', 'label' => 'تصویر اشتراک‌گذاری (Open Graph)', 'desc' => 'ابعاد پیشنهادی ۱۲۰۰×۶۳۰.', 'default' => ''],
                    'twitter_site'     => ['type' => 'text', 'label' => 'نام کاربری X/توییتر (بدون @)', 'default' => ''],
                    'verify_google'    => ['type' => 'text', 'label' => 'کد تأیید Google Search Console', 'default' => ''],
                    'verify_bing'      => ['type' => 'text', 'label' => 'کد تأیید Bing', 'default' => ''],
                    'robots_extra'     => ['type' => 'textarea', 'label' => 'قوانین اضافه robots.txt', 'default' => ''],
                    'noindex_site'     => self::toggle('جلوگیری از ایندکس کل سایت (حالت توسعه)', '0'),
                ]],
                'schema' => ['title' => 'اسکیما', 'fields' => [
                    'schema_enable'     => self::toggle('فعال‌سازی اسکیمای SoftwareApplication، سازمان و سوالات متداول'),
                    'schema_name'       => ['type' => 'text', 'label' => 'نام نرم‌افزار', 'default' => 'Pingto'],
                    'schema_category'   => ['type' => 'select', 'label' => 'دسته نرم‌افزار', 'choices' => ['GameApplication' => 'GameApplication', 'UtilitiesApplication' => 'UtilitiesApplication', 'NetworkingApplication' => 'NetworkingApplication'], 'default' => 'GameApplication'],
                    'schema_os'         => ['type' => 'text', 'label' => 'سیستم‌عامل (انگلیسی)', 'default' => 'Windows'],
                    'schema_price'      => ['type' => 'text', 'label' => 'قیمت پیشنهاد (Offer)', 'desc' => 'برای اشتراک رایگان آزمایشی ۰. خالی = بدون Offer.', 'default' => '0'],
                    'schema_currency'   => ['type' => 'text', 'label' => 'واحد پول (ISO 4217)', 'default' => 'IRR'],
                    'schema_offer_desc' => ['type' => 'text', 'label' => 'توضیح پیشنهاد', 'default' => 'اشتراک رایگان ۲ روزه برای کاربران جدید'],
                    'org_name'          => ['type' => 'text', 'label' => 'نام سازمان (اختیاری)', 'desc' => 'خالی = نام سایت.', 'default' => ''],
                ]],
            ],

            /* ============================================================ Security */
            'security' => [
                'security' => ['title' => 'تنظیمات امنیتی', 'fields' => [
                    '_h1'                   => ['type' => 'heading', 'label' => 'ورود و نشست'],
                    'login_max_attempts'    => ['type' => 'number', 'label' => 'حداکثر تلاش ناموفق ورود', 'default' => 5, 'min' => 3, 'max' => 20],
                    'login_lockout_minutes' => ['type' => 'number', 'label' => 'مدت مسدودسازی (دقیقه)', 'default' => 15, 'min' => 1, 'max' => 1440],
                    'session_idle_minutes'  => ['type' => 'number', 'label' => 'خروج خودکار پس از عدم فعالیت (دقیقه)', 'default' => 30, 'min' => 5, 'max' => 480],
                    'trust_proxy'           => self::toggle('اعتماد به هدر X-Forwarded-For / Cloudflare (فقط اگر پشت CDN هستید)', '0'),
                    '_h2'                   => ['type' => 'heading', 'label' => 'هدرهای امنیتی'],
                    'csp_enable'            => self::toggle('فعال‌سازی Content-Security-Policy در سایت'),
                    'csp_script_hosts'      => ['type' => 'text', 'label' => 'دامنه‌های مجاز اسکریپت خارجی (با کاما)', 'desc' => 'مثال: www.googletagmanager.com', 'default' => ''],
                    'hsts'                  => self::toggle('فعال‌سازی HSTS (فقط وقتی SSL دائمی دارید)', '0'),
                    '_h3'                   => ['type' => 'heading', 'label' => 'نمادها و محتوای جاسازی‌شده'],
                    'badge_hosts'           => ['type' => 'text', 'label' => 'دامنه‌های مجاز iframe نماد اعتماد', 'default' => 'enamad.ir,samandehi.ir,ecunion.ir,zarinpal.com'],
                    'embed_hosts'           => ['type' => 'text', 'label' => 'دامنه‌های مجاز ویدیو در آموزش‌ها', 'default' => 'aparat.com,youtube.com,youtube-nocookie.com'],
                    '_h4'                   => ['type' => 'heading', 'label' => 'بارگذاری و کارایی'],
                    'upload_max_kb'         => ['type' => 'number', 'label' => 'حداکثر حجم تصویر (کیلوبایت)', 'default' => 2048, 'min' => 100, 'max' => 8192],
                    'convert_webp'          => self::toggle('تبدیل خودکار تصاویر به WebP'),
                    'page_cache'            => self::toggle('کش صفحات (افزایش چشمگیر سرعت)'),
                    'page_cache_ttl'        => ['type' => 'number', 'label' => 'مدت اعتبار کش (ثانیه)', 'default' => 3600, 'min' => 60, 'max' => 86400],
                    'log_retention_days'    => ['type' => 'number', 'label' => 'نگهداری گزارش‌ها (روز)', 'default' => 90, 'min' => 7, 'max' => 365],
                ]],
            ],
        ];

        return self::$groups;
    }

    /** @return array<string, array> flat key => field (headings excluded) */
    public static function fields(): array
    {
        static $flat = null;
        if ($flat === null) {
            $flat = [];
            foreach (self::groups() as $tabs) {
                foreach ($tabs as $tab) {
                    foreach ($tab['fields'] as $k => $f) {
                        if ($f['type'] !== 'heading') {
                            $flat[$k] = $f;
                        }
                    }
                }
            }
        }
        return $flat;
    }

    public static function defaults(): array
    {
        static $d = null;
        if ($d === null) {
            $d = [];
            foreach (self::fields() as $k => $f) {
                $d[$k] = $f['default'] ?? ($f['type'] === 'repeater' ? [] : '');
            }
        }
        return $d;
    }

    /**
     * Sanitizes one value according to its field definition.
     */
    public static function sanitize(mixed $raw, array $field): mixed
    {
        $default = $field['default'] ?? '';
        switch ($field['type']) {
            case 'text':
                return Sanitizer::text(is_scalar($raw) ? $raw : '', 500);
            case 'textarea':
                return Sanitizer::multiline(is_scalar($raw) ? $raw : '', 10000);
            case 'url':
                return Sanitizer::link(is_scalar($raw) ? $raw : '');
            case 'email':
                $v = trim((string) (is_scalar($raw) ? $raw : ''));
                return filter_var($v, FILTER_VALIDATE_EMAIL) ? $v : '';
            case 'color':
                $v = strtolower(trim((string) (is_scalar($raw) ? $raw : '')));
                return preg_match('/^#[0-9a-f]{6}$/', $v) ? $v : $default;
            case 'checkbox':
                return (string) (is_scalar($raw) ? $raw : '') === '1' ? '1' : '0';
            case 'select':
                $v = (string) (is_scalar($raw) ? $raw : '');
                return array_key_exists($v, $field['choices']) ? $v : $default;
            case 'number':
                $n = is_numeric($raw) ? (int) round((float) $raw) : (int) $default;
                if (isset($field['min'])) {
                    $n = max((int) $field['min'], $n);
                }
                if (isset($field['max'])) {
                    $n = min((int) $field['max'], $n);
                }
                return $n;
            case 'css':
                $css = strip_tags((string) (is_scalar($raw) ? $raw : ''));
                return mb_substr((string) preg_replace('#</?style|expression\s*\(|javascript:|@import#i', '', $css), 0, 30000);
            case 'code':
                // Admin-only analytics / verification snippets (trusted like WordPress unfiltered_html).
                return mb_substr((string) (is_scalar($raw) ? $raw : ''), 0, 20000);
            case 'badge':
                return Sanitizer::badge((string) (is_scalar($raw) ? $raw : ''));
            case 'image':
                $v = (string) (is_scalar($raw) ? $raw : '');
                return pt_valid_upload_path($v) ? $v : '';
            case 'repeater':
                if (!is_array($raw)) {
                    return [];
                }
                $rows = [];
                foreach (array_slice(array_values($raw), 0, 60) as $row) {
                    if (!is_array($row)) {
                        continue;
                    }
                    $clean = [];
                    foreach ($field['fields'] as $sk => $sf) {
                        $clean[$sk] = self::sanitize($row[$sk] ?? ($sf['type'] === 'checkbox' ? '0' : ($sf['default'] ?? '')), $sf);
                    }
                    $rows[] = $clean;
                }
                return $rows;
        }
        return Sanitizer::text(is_scalar($raw) ? $raw : '');
    }
}
