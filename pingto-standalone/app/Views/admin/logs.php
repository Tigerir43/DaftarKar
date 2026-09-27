<?php
/**
 * @var array  $rows
 * @var int    $page
 * @var int    $pages
 * @var string $event
 * @var array  $events
 */
?>
<div class="ad-head"><h1>گزارش رویدادها</h1></div>
<form class="ad-search" method="get" action="<?= e(admin_url('logs')) ?>">
    <select name="event" aria-label="نوع رویداد">
        <option value="">همه رویدادها</option>
        <?php foreach ($events as $ev) : ?>
            <option value="<?= e($ev) ?>"<?= $ev === $event ? ' selected' : '' ?>><?= e($ev) ?></option>
        <?php endforeach; ?>
    </select>
    <button class="ad-btn ad-btn--ghost ad-btn--sm" type="submit">فیلتر</button>
</form>
<div class="ad-card ad-card--flush"><?php partial('admin/log-table', ['rows' => $rows]); ?></div>
<?php if ($pages > 1) : ?>
    <nav class="ad-pager" aria-label="صفحه‌بندی">
        <?php for ($i = max(1, $page - 5); $i <= min($pages, $page + 5); $i++) : ?>
            <a href="<?= e(admin_url('logs') . '?page=' . $i . ($event !== '' ? '&event=' . rawurlencode($event) : '')) ?>"<?= $i === $page ? ' class="is-active"' : '' ?>><?= e(fa_num($i)) ?></a>
        <?php endfor; ?>
    </nav>
<?php endif; ?>
