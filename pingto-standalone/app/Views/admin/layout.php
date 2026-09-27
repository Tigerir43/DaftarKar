<?php
/**
 * Admin layout: sidebar navigation + content.
 *
 * @var string     $content
 * @var ?array     $admin
 * @var array      $flash
 */

use App\Core\Csrf;
use App\Core\Router;

$path = Router::path('/admin');
$nav = [
    ['', 'داشبورد', 'home'],
    ['settings/site', 'تنظیمات وب‌سایت', 'sliders'],
    ['settings/home', 'ویرایشگر صفحه اصلی', 'layout'],
    ['faq', 'سوالات متداول', 'message'],
    ['tutorials', 'آموزش‌ها', 'book'],
    ['categories', 'دسته‌های آموزش', 'folder'],
    ['games', 'بازی‌ها', 'gamepad'],
    ['downloads', 'نسخه‌ها و دانلود', 'download'],
    ['settings/download', 'صفحه دانلود', 'windows'],
    ['pages', 'صفحات', 'file'],
    ['settings/seo', 'سئو', 'search'],
    ['backup', 'پشتیبان‌گیری', 'database'],
    ['security', 'امنیت', 'shield'],
    ['logs', 'گزارش‌ها', 'list'],
];
$isActive = static function (string $slug) use ($path): bool {
    if ($slug === '') {
        return $path === '/';
    }
    return $path === '/' . $slug || str_starts_with($path, '/' . $slug . '/');
};
?>
<!doctype html>
<html lang="fa-IR" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<meta name="csrf-token" content="<?= e(Csrf::token()) ?>">
<meta name="upload-url" content="<?= e(admin_url('upload-image')) ?>">
<title>پنل مدیریت پینگتو</title>
<link rel="icon" href="<?= e(url('assets/images/favicon.svg')) ?>" type="image/svg+xml">
<link rel="preload" href="<?= e(url('assets/fonts/Vazirmatn-Variable.woff2')) ?>" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="<?= e(asset('css/admin.css')) ?>">
</head>
<body class="pa">
<?php if ($admin) : ?>
<input type="checkbox" id="pa-nav-toggle" class="pa-nav-toggle" hidden>
<aside class="pa-side">
    <a class="pa-brand" href="<?= e(admin_url()) ?>"><?= logo_mark(34) ?><span>پنل پینگتو</span></a>
    <nav class="pa-nav" aria-label="منوی مدیریت">
        <?php foreach ($nav as [$slug, $label, $ic]) : ?>
            <a href="<?= e(admin_url($slug)) ?>"<?= $isActive($slug) ? ' class="is-active" aria-current="page"' : '' ?>><?= icon($ic, 18) ?><span><?= e($label) ?></span></a>
        <?php endforeach; ?>
    </nav>
    <div class="pa-side__foot">
        <a class="pa-btn pa-btn--ghost pa-btn--sm pa-btn--block" href="<?= e(url('/')) ?>" target="_blank" rel="noopener"><?= icon('external', 16) ?>مشاهده سایت</a>
        <p class="pa-credit">Pingto v<?= e(PT_VERSION) ?> — <a href="https://soradigital.ir" target="_blank" rel="noopener">Sora Digital</a></p>
    </div>
</aside>
<label for="pa-nav-toggle" class="pa-overlay" aria-hidden="true"></label>
<?php endif; ?>

<div class="pa-main<?= $admin ? '' : ' pa-main--full' ?>">
    <?php if ($admin) : ?>
        <header class="pa-top">
            <label for="pa-nav-toggle" class="pa-burger" aria-label="منو"><?= icon('menu', 22) ?></label>
            <div class="pa-top__user"><?= icon('user', 18) ?><span><?= e((string) ($admin['display_name'] ?: $admin['username'])) ?></span></div>
            <form method="post" action="<?= e(admin_url('logout')) ?>" class="pa-top__logout">
                <?= Csrf::field() ?>
                <button type="submit" class="pa-btn pa-btn--ghost pa-btn--sm"><?= icon('logout', 16) ?>خروج</button>
            </form>
        </header>
    <?php endif; ?>

    <main class="pa-content">
        <?php foreach ($flash as [$type, $msg]) : ?>
            <div class="pa-alert pa-alert--<?= e($type) ?>" role="<?= $type === 'error' ? 'alert' : 'status' ?>"><?= e($msg) ?></div>
        <?php endforeach; ?>
        <?= $content ?>
    </main>
</div>
<script src="<?= e(asset('js/admin.js')) ?>" defer></script>
</body>
</html>
