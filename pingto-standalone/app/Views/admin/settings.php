<?php
/**
 * Schema-driven settings page with tabs.
 *
 * @var string $title
 * @var string $slug
 * @var array  $tabs
 * @var string $tab
 * @var array  $values
 * @var string $action
 */

use App\Core\Csrf;
use App\Core\Form;
?>
<div class="pa-head">
    <h1><?= e($title) ?></h1>
    <?php if ($slug === 'home') : ?>
        <a class="pa-btn pa-btn--ghost pa-btn--sm" href="<?= e(url('/')) ?>" target="_blank" rel="noopener"><?= icon('external', 16) ?>پیش‌نمایش صفحه اصلی</a>
    <?php elseif ($slug === 'download') : ?>
        <a class="pa-btn pa-btn--ghost pa-btn--sm" href="<?= e(url('download')) ?>" target="_blank" rel="noopener"><?= icon('external', 16) ?>مشاهده صفحه دانلود</a>
    <?php endif; ?>
</div>

<?php if (count($tabs) > 1) : ?>
    <nav class="pa-tabs" aria-label="بخش‌ها">
        <?php foreach ($tabs as $key => $t) : ?>
            <a href="<?= e(admin_url('settings/' . $slug . '?tab=' . rawurlencode($key))) ?>"<?= $key === $tab ? ' class="is-active" aria-current="page"' : '' ?>><?= e($t['title']) ?></a>
        <?php endforeach; ?>
    </nav>
<?php endif; ?>

<form method="post" action="<?= e($action) ?>" enctype="multipart/form-data" class="pa-card pa-form" data-dirty-guard>
    <?= Csrf::field() ?>
    <?php if ($slug === 'home' && $tab === 'games') : ?>
        <p class="pa-note">فهرست بازی‌ها (نام، لوگو، توضیحات و سئو) از بخش <a href="<?= e(admin_url('games')) ?>">بازی‌ها</a> مدیریت می‌شود.</p>
    <?php elseif ($slug === 'home' && $tab === 'faq') : ?>
        <p class="pa-note">پرسش‌ها از بخش <a href="<?= e(admin_url('faq')) ?>">سوالات متداول</a> مدیریت می‌شوند.</p>
    <?php elseif ($slug === 'home' && $tab === 'download') : ?>
        <p class="pa-note">نسخه، لینک دانلود، حجم و تاریخ انتشار از بخش <a href="<?= e(admin_url('downloads')) ?>">نسخه‌ها و دانلود</a> خوانده می‌شود.</p>
    <?php endif; ?>
    <?php foreach ($tabs[$tab]['fields'] as $key => $f) : ?>
        <?= Form::field($key, $f, $values[$key] ?? ($f['default'] ?? '')) ?>
    <?php endforeach; ?>
    <div class="pa-actions pa-actions--sticky">
        <button type="submit" class="pa-btn pa-btn--primary">ذخیره تغییرات</button>
    </div>
</form>
