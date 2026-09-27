<?php
/**
 * Public layout: document head, site header, main, footer.
 *
 * @var string $content
 * @var array  $seo
 * @var string $context
 */

use App\Core\Response;
use App\Core\Seo;

$vars = [
    '--pt-primary' => opt('color_primary', '#1f6bff'),
    '--pt-accent'  => opt('color_accent', '#27c6ff'),
    '--pt-success' => opt('color_success', '#1ed67e'),
    '--pt-danger'  => opt('color_danger', '#ff4760'),
    '--pt-bg'      => opt('color_bg', '#050a18'),
    '--pt-surface' => opt('color_surface', '#0b152f'),
    '--pt-text'    => opt('color_text', '#edf2ff'),
    '--pt-muted'   => opt('color_muted', '#8e9cc0'),
];
$css = '';
foreach ($vars as $k => $v) {
    if (preg_match('/^#[0-9a-f]{6}$/i', (string) $v)) {
        $css .= $k . ':' . $v . ';';
    }
}
$system = 'system-ui,-apple-system,"Segoe UI",Tahoma,sans-serif';
$css .= '--pt-font:' . (opt('font_family') === 'system' ? $system : '"Vazirmatn",' . $system) . ';';
$css .= '--pt-font-size:' . (int) opt('font_size_base', 16) . 'px;';
$css .= '--pt-heading-weight:' . (int) opt('heading_weight', 800) . ';';
$css .= '--pt-logo-h:' . (int) opt('logo_height', 40) . 'px;';

$bodyClass = ['pt-body'];
if (opt_on('header_sticky')) {
    $bodyClass[] = 'pt-has-sticky-header';
}
if (!opt_on('animations')) {
    $bodyClass[] = 'pt-no-anim';
}
if (($context ?? '') === 'home' && opt_on('show_hero')) {
    $bodyClass[] = 'pt-landing';
}
$favicon = upload_url((string) opt('favicon', ''));
$customCss = trim((string) opt('custom_css', ''));
?>
<!doctype html>
<html lang="fa-IR" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<script><?= Response::JS_FLAG ?></script>
<?= Seo::head($seo ?? []) ?>
<meta name="theme-color" content="<?= e((string) opt('color_bg', '#050a18')) ?>">
<meta name="generator" content="Pingto">
<?php if ($favicon !== '') : ?>
<link rel="icon" href="<?= e($favicon) ?>">
<link rel="apple-touch-icon" href="<?= e($favicon) ?>">
<?php else : ?>
<link rel="icon" href="<?= e(url('assets/images/favicon.svg')) ?>" type="image/svg+xml">
<?php endif; ?>
<link rel="manifest" href="<?= e(url('site.webmanifest')) ?>">
<?php if (opt_on('preload_font') && opt('font_family') !== 'system') : ?>
<link rel="preload" href="<?= e(url('assets/fonts/Vazirmatn-Variable.woff2')) ?>" as="font" type="font/woff2" crossorigin>
<?php endif; ?>
<link rel="stylesheet" href="<?= e(asset('css/main.min.css')) ?>">
<style>:root{<?= $css ?>}<?= $customCss !== '' ? "\n" . str_ireplace('</style', '', $customCss) : '' ?></style>
<?= (string) opt('header_code', '') ?>
</head>
<body class="<?= e(implode(' ', $bodyClass)) ?>">
<a class="pt-skip-link screen-reader-text" href="#pt-main">رفتن به محتوا</a>
<div class="pt-site" id="top">
<?php partial('partials/header', ['context' => $context ?? '']); ?>
<main id="pt-main" class="pt-main">
<?= $content ?>
</main>
<?php partial('partials/footer', ['context' => $context ?? '']); ?>
</div>
<script src="<?= e(asset('js/main.min.js')) ?>" defer></script>
<?= (string) opt('footer_code', '') ?>
</body>
</html>
