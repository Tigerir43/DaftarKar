<?php
/**
 * Default content inserted by the installer (FAQ, games, tutorial
 * categories, sample tutorial, legal pages, first release entry).
 * Settings are not seeded: their defaults live in App\Core\Schema.
 */

declare(strict_types=1);

use App\Core\DB;

return static function (): void {
    $now = date('Y-m-d H:i:s');

    $faqs = [
        ['آیا پینگتو باعث کاهش پینگ می‌شود؟', 'تمرکز اصلی پینگتو روی کاهش جیتر و پکت لاست و ایجاد اتصالی پایدار است. در بسیاری از موارد، انتخاب مسیر بهینه باعث کاهش پینگ هم می‌شود؛ اما مهم‌تر از عدد پینگ، یکنواخت بودن آن است که تجربه واقعی شما در بازی را می‌سازد.'],
        ['تفاوت پینگتو با VPN چیست؟', 'VPNها معمولاً برای تغییر آی‌پی و حریم خصوصی ساخته شده‌اند و مسیر ترافیک را برای بازی بهینه نمی‌کنند؛ حتی گاهی جیتر را بیشتر می‌کنند. پینگتو مخصوص بازی طراحی شده و ترافیک بازی را از مسیرهای بهینه و پایدار به سرور بازی می‌رساند.'],
        ['آیا محدودیت حجم دارد؟', 'خیر. اشتراک‌های پینگتو محدودیت حجم ندارند و می‌توانید بدون نگرانی از مصرف ترافیک بازی کنید.'],
        ['چگونه اشتراک رایگان دریافت کنم؟', 'کافی است نرم‌افزار را دانلود و نصب کنید و داخل برنامه حساب کاربری بسازید. اشتراک رایگان ۲ روزه به‌صورت خودکار برای کاربران جدید فعال می‌شود.'],
        ['روی چه بازی‌هایی کار می‌کند؟', 'پینگتو از بازی‌های آنلاین محبوبی مانند Rainbow Six Siege، Valorant، Counter-Strike 2، PUBG، Call of Duty، Fortnite و EA FC پشتیبانی می‌کند و فهرست بازی‌ها به‌طور مداوم در حال گسترش است.'],
        ['خرید و تمدید اشتراک چگونه انجام می‌شود؟', 'ثبت‌نام، خرید، تمدید و مدیریت اشتراک به‌صورت کامل داخل نرم‌افزار و از طریق درگاه پرداخت امن انجام می‌شود.'],
    ];
    foreach ($faqs as $i => [$q, $a]) {
        DB::insert('faq', ['question' => $q, 'answer' => '<p>' . e($a) . '</p>', 'sort_order' => $i + 1, 'is_active' => 1, 'created_at' => $now, 'updated_at' => $now]);
    }

    $games = [
        ['Rainbow Six Siege', 'rainbow-six-siege', 'stacked', 'شوتر تاکتیکی رقابتی یوبیسافت'],
        ['Valorant', 'valorant', 'wide', 'شوتر تاکتیکی ۵ به ۵ رایت گیمز'],
        ['CS2', 'cs2', 'italic', 'Counter-Strike 2 — رقابتی‌ترین شوتر آنلاین'],
        ['PUBG Battlegrounds', 'pubg-battlegrounds', 'stacked', 'بتل رویال محبوب کرافتون'],
        ['Call of Duty', 'call-of-duty', 'bold', 'مجموعه شوترهای آنلاین اکتیویژن'],
        ['EA FC', 'ea-fc', 'italic', 'بازی فوتبال آنلاین EA Sports'],
        ['Fortnite', 'fortnite', 'bold', 'بتل رویال و سندباکس اپیک گیمز'],
    ];
    foreach ($games as $i => [$name, $slug, $style, $short]) {
        DB::insert('games', [
            'name' => $name, 'slug' => $slug, 'logo' => '', 'style' => $style, 'short_description' => $short,
            'description' => '<p>پینگتو با کاهش جیتر و پکت لاست، اتصال شما به سرورهای ' . e($name) . ' را پایدارتر می‌کند تا بدون لگ ناگهانی، پرش کاراکتر و قطع‌ووصل بازی کنید.</p>',
            'seo_title' => 'کاهش جیتر و لگ در ' . $name . ' با پینگتو',
            'seo_description' => 'اتصال پایدارتر به سرورهای ' . $name . ' با پینگتو؛ کاهش جیتر و پکت لاست و پینگ کمتر به‌عنوان مزیت جانبی.',
            'sort_order' => $i + 1, 'is_active' => 1, 'created_at' => $now, 'updated_at' => $now,
        ]);
    }

    $cat = DB::insert('tutorial_categories', ['name' => 'شروع کار', 'slug' => 'getting-started', 'description' => 'نصب و راه‌اندازی پینگتو', 'sort_order' => 1, 'created_at' => $now, 'updated_at' => $now]);
    DB::insert('tutorial_categories', ['name' => 'رفع مشکلات', 'slug' => 'troubleshooting', 'description' => 'حل مشکلات رایج اتصال', 'sort_order' => 2, 'created_at' => $now, 'updated_at' => $now]);

    DB::insert('tutorials', [
        'category_id' => $cat,
        'title' => 'آموزش نصب و راه‌اندازی پینگتو',
        'slug' => 'install-pingto',
        'excerpt' => 'در این آموزش مراحل دانلود، نصب و اولین اتصال با پینگتو را قدم‌به‌قدم می‌بینید.',
        'content' => "<h2>۱. دانلود نسخه رسمی</h2><p>از صفحه دانلود وب‌سایت، آخرین نسخه رسمی پینگتو برای ویندوز را دریافت کنید.</p>"
            . "<h2>۲. نصب نرم‌افزار</h2><p>فایل نصبی را اجرا کرده و مراحل نصب را دنبال کنید.</p>"
            . "<h2>۳. ساخت حساب و اشتراک رایگان</h2><p>داخل برنامه ثبت‌نام کنید؛ <strong>۲ روز اشتراک رایگان</strong> به‌صورت خودکار فعال می‌شود.</p>"
            . "<h2>۴. انتخاب بازی و سرور</h2><ul><li>بازی خود را از فهرست انتخاب کنید.</li><li>سرور پیشنهادی را بپذیرید یا دستی انتخاب کنید.</li><li>روی دکمه اتصال بزنید و بازی را اجرا کنید.</li></ul>",
        'cover' => '', 'seo_title' => '', 'seo_description' => '', 'status' => 'published',
        'published_at' => $now, 'created_at' => $now, 'updated_at' => $now,
    ]);

    $pages = [
        ['درباره ما', 'about', '<p>پینگتو نرم‌افزار بهینه‌سازی اتصال اینترنت برای بازی‌های آنلاین است که با تمرکز بر کاهش جیتر و پکت لاست، تجربه‌ای پایدارتر برای گیمرهای ایرانی فراهم می‌کند.</p>'],
        ['حریم خصوصی', 'privacy', '<p>وب‌سایت پینگتو از بازدیدکنندگان حساب کاربری نمی‌سازد و اطلاعات شخصی جمع‌آوری نمی‌کند. ثبت‌نام و پرداخت فقط داخل نرم‌افزار انجام می‌شود.</p>'],
        ['قوانین و مقررات', 'terms', '<p>استفاده از نرم‌افزار پینگتو به معنی پذیرش قوانین و مقررات سرویس است.</p>'],
    ];
    foreach ($pages as $i => [$title, $slug, $content]) {
        DB::insert('pages', ['title' => $title, 'slug' => $slug, 'content' => $content, 'status' => 'published', 'in_footer' => 1, 'sort_order' => $i + 1, 'created_at' => $now, 'updated_at' => $now]);
    }

    DB::insert('downloads', [
        'version' => '1.0.0', 'download_url' => '', 'file_size' => '', 'release_date' => date('Y-m-d'),
        'changelog' => "انتشار نسخه اول\nکاهش جیتر و پکت لاست در بازی‌های آنلاین", 'is_current' => 1, 'created_at' => $now, 'updated_at' => $now,
    ]);
};
