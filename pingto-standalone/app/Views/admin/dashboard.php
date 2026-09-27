<?php
/**
 * @var array  $stats
 * @var array  $warnings
 * @var ?array $release
 * @var array  $logs
 * @var array  $system
 */

use App\Core\Csrf;
?>
<div class="ad-head">
    <h1>داشبورد</h1>
    <form method="post" action="<?= e(admin_url('cache/clear')) ?>">
        <?= Csrf::field() ?>
        <button class="ad-btn ad-btn--ghost ad-btn--sm" type="submit"><?= icon('refresh', 16) ?>پاک‌سازی کش سایت</button>
    </form>
</div>

<?php if ($warnings) : ?>
    <div class="ad-card ad-card--warn">
        <h2 class="ad-card__title"><?= icon('shield', 18) ?>موارد نیازمند توجه</h2>
        <ul class="ad-list">
            <?php foreach ($warnings as $w) : ?><li><?= e($w) ?></li><?php endforeach; ?>
        </ul>
    </div>
<?php endif; ?>

<div class="ad-stats">
    <?php foreach ($stats as [$label, $n, $ic, $link]) : ?>
        <a class="ad-stat" href="<?= e(admin_url($link)) ?>">
            <span class="ad-stat__icon"><?= icon($ic, 22) ?></span>
            <strong><?= e(fa_num($n)) ?></strong>
            <span><?= e($label) ?></span>
        </a>
    <?php endforeach; ?>
</div>

<div class="ad-grid-2">
    <div class="ad-card">
        <h2 class="ad-card__title"><?= icon('download', 18) ?>نسخه فعلی نرم‌افزار</h2>
        <?php if ($release) : ?>
            <dl class="ad-dl">
                <div><dt>نسخه</dt><dd dir="ltr"><?= e($release['version']) ?></dd></div>
                <div><dt>تاریخ انتشار</dt><dd><?= e(fa_date($release['release_date'])) ?></dd></div>
                <div><dt>حجم</dt><dd><?= e($release['file_size'] ?: '—') ?></dd></div>
                <div><dt>لینک</dt><dd dir="ltr" class="ad-ellipsis"><?= e($release['download_url'] ?: '—') ?></dd></div>
            </dl>
            <a class="ad-btn ad-btn--ghost ad-btn--sm" href="<?= e(admin_url('downloads/' . (int) $release['id'] . '/edit')) ?>">ویرایش نسخه</a>
        <?php endif; ?>
        <a class="ad-btn ad-btn--primary ad-btn--sm" href="<?= e(admin_url('downloads/new')) ?>">+ انتشار نسخه جدید</a>
    </div>
    <div class="ad-card">
        <h2 class="ad-card__title"><?= icon('cpu', 18) ?>اطلاعات سیستم</h2>
        <dl class="ad-dl">
            <?php foreach ($system as $k => $v) : ?>
                <div><dt><?= e($k) ?></dt><dd dir="auto"><?= e($v) ?></dd></div>
            <?php endforeach; ?>
        </dl>
    </div>
</div>

<div class="ad-card">
    <h2 class="ad-card__title"><?= icon('list', 18) ?>آخرین رویدادها <a class="ad-link" href="<?= e(admin_url('logs')) ?>">همه</a></h2>
    <?php partial('admin/log-table', ['rows' => $logs]); ?>
</div>
