<?php
/**
 * Generic entity list with search, sorting and delete.
 *
 * @var string $entity
 * @var array  $def
 * @var array  $rows
 * @var string $q
 * @var int    $page
 * @var int    $pages
 * @var int    $total
 */

use App\Controllers\Admin\Crud;
use App\Core\Csrf;

$sortable = !empty($def['sortable']) && $q === '' && count($rows) > 1;
$titleKey = (string) array_key_first(array_filter($def['list'], static fn ($k) => in_array($k, ['question', 'title', 'name', 'version'], true), ARRAY_FILTER_USE_KEY));
?>
<div class="ad-head">
    <h1><?= e($def['title']) ?> <small class="ad-muted">(<?= e(fa_num($total)) ?>)</small></h1>
    <div class="ad-head__tools">
        <?php if ($entity === 'downloads') : ?>
            <a class="ad-btn ad-btn--ghost ad-btn--sm" href="<?= e(admin_url('settings/download')) ?>">متن‌های صفحه دانلود</a>
        <?php endif; ?>
        <a class="ad-btn ad-btn--primary ad-btn--sm" href="<?= e(admin_url($entity . '/new')) ?>">+ افزودن <?= e($def['singular']) ?></a>
    </div>
</div>

<?php if (!empty($def['search'])) : ?>
    <form class="ad-search" method="get" action="<?= e(admin_url($entity)) ?>">
        <input type="search" name="q" value="<?= e($q) ?>" placeholder="جستجو…" maxlength="80" aria-label="جستجو">
        <button class="ad-btn ad-btn--ghost ad-btn--sm" type="submit"><?= icon('search', 16) ?></button>
    </form>
<?php endif; ?>

<div class="ad-card ad-card--flush">
    <?php if ($sortable) : ?>
        <form method="post" action="<?= e(admin_url($entity . '/sort')) ?>" id="ad-sort-form" data-sort-form>
            <?= Csrf::field() ?>
        </form>
    <?php endif; ?>
    <div class="ad-table-wrap">
        <table class="ad-table">
            <thead>
                <tr>
                    <?php if ($sortable) : ?><th class="ad-col-sort">ترتیب</th><?php endif; ?>
                    <?php foreach ($def['list'] as $label) : ?><th><?= e($label) ?></th><?php endforeach; ?>
                    <th class="ad-col-actions">عملیات</th>
                </tr>
            </thead>
            <tbody data-sortable>
            <?php foreach ($rows as $r) : ?>
                <tr>
                    <?php if ($sortable) : ?>
                        <td class="ad-col-sort">
                            <input type="hidden" name="ids[]" value="<?= (int) $r['id'] ?>" form="ad-sort-form">
                            <button type="button" class="ad-icon-btn" data-move="up" aria-label="بالا">▲</button>
                            <button type="button" class="ad-icon-btn" data-move="down" aria-label="پایین">▼</button>
                        </td>
                    <?php endif; ?>
                    <?php foreach (array_keys($def['list']) as $key) : ?>
                        <td<?= $key === $titleKey ? ' class="ad-col-title"' : '' ?>>
                            <?php if ($key === $titleKey) : ?>
                                <a href="<?= e(admin_url($entity . '/' . (int) $r['id'] . '/edit')) ?>"><?= Crud::cell($entity, $key, $r, $def) ?></a>
                            <?php else : ?>
                                <?= Crud::cell($entity, $key, $r, $def) ?>
                            <?php endif; ?>
                        </td>
                    <?php endforeach; ?>
                    <td class="ad-col-actions">
                        <a class="ad-icon-btn" href="<?= e(admin_url($entity . '/' . (int) $r['id'] . '/edit')) ?>" title="ویرایش" aria-label="ویرایش"><?= icon('edit', 16) ?></a>
                        <?php if (isset($def['view']) && isset($r['slug'])) : ?>
                            <a class="ad-icon-btn" href="<?= e(url($def['view'] . rawurlencode((string) $r['slug']))) ?>" target="_blank" rel="noopener" title="مشاهده" aria-label="مشاهده"><?= icon('external', 16) ?></a>
                        <?php endif; ?>
                        <form method="post" action="<?= e(admin_url($entity . '/' . (int) $r['id'] . '/delete')) ?>" class="ad-inline" data-confirm="از حذف این مورد اطمینان دارید؟ این عمل قابل بازگشت نیست.">
                            <?= Csrf::field() ?>
                            <button type="submit" class="ad-icon-btn ad-icon-btn--danger" title="حذف" aria-label="حذف"><?= icon('trash', 16) ?></button>
                        </form>
                    </td>
                </tr>
            <?php endforeach; ?>
            <?php if (!$rows) : ?>
                <tr><td colspan="<?= count($def['list']) + 2 ?>" class="ad-muted ad-empty">موردی یافت نشد.</td></tr>
            <?php endif; ?>
            </tbody>
        </table>
    </div>
    <?php if ($sortable) : ?>
        <div class="ad-actions"><button type="submit" form="ad-sort-form" class="ad-btn ad-btn--ghost ad-btn--sm" data-sort-save disabled>ذخیره ترتیب</button></div>
    <?php endif; ?>
</div>

<?php if ($pages > 1) : ?>
    <nav class="ad-pager" aria-label="صفحه‌بندی">
        <?php for ($i = 1; $i <= $pages; $i++) : ?>
            <a href="<?= e(admin_url($entity) . '?page=' . $i . ($q !== '' ? '&q=' . rawurlencode($q) : '')) ?>"<?= $i === $page ? ' class="is-active" aria-current="page"' : '' ?>><?= e(fa_num($i)) ?></a>
        <?php endfor; ?>
    </nav>
<?php endif; ?>
