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
<div class="pa-head">
    <h1><?= e($def['title']) ?> <small class="pa-muted">(<?= e(fa_num($total)) ?>)</small></h1>
    <div class="pa-head__tools">
        <?php if ($entity === 'downloads') : ?>
            <a class="pa-btn pa-btn--ghost pa-btn--sm" href="<?= e(admin_url('settings/download')) ?>">متن‌های صفحه دانلود</a>
        <?php endif; ?>
        <a class="pa-btn pa-btn--primary pa-btn--sm" href="<?= e(admin_url($entity . '/new')) ?>">+ افزودن <?= e($def['singular']) ?></a>
    </div>
</div>

<?php if (!empty($def['search'])) : ?>
    <form class="pa-search" method="get" action="<?= e(admin_url($entity)) ?>">
        <input type="search" name="q" value="<?= e($q) ?>" placeholder="جستجو…" maxlength="80" aria-label="جستجو">
        <button class="pa-btn pa-btn--ghost pa-btn--sm" type="submit"><?= icon('search', 16) ?></button>
    </form>
<?php endif; ?>

<div class="pa-card pa-card--flush">
    <?php if ($sortable) : ?>
        <form method="post" action="<?= e(admin_url($entity . '/sort')) ?>" id="pa-sort-form" data-sort-form>
            <?= Csrf::field() ?>
        </form>
    <?php endif; ?>
    <div class="pa-table-wrap">
        <table class="pa-table">
            <thead>
                <tr>
                    <?php if ($sortable) : ?><th class="pa-col-sort">ترتیب</th><?php endif; ?>
                    <?php foreach ($def['list'] as $label) : ?><th><?= e($label) ?></th><?php endforeach; ?>
                    <th class="pa-col-actions">عملیات</th>
                </tr>
            </thead>
            <tbody data-sortable>
            <?php foreach ($rows as $r) : ?>
                <tr>
                    <?php if ($sortable) : ?>
                        <td class="pa-col-sort">
                            <input type="hidden" name="ids[]" value="<?= (int) $r['id'] ?>" form="pa-sort-form">
                            <button type="button" class="pa-icon-btn" data-move="up" aria-label="بالا">▲</button>
                            <button type="button" class="pa-icon-btn" data-move="down" aria-label="پایین">▼</button>
                        </td>
                    <?php endif; ?>
                    <?php foreach (array_keys($def['list']) as $key) : ?>
                        <td<?= $key === $titleKey ? ' class="pa-col-title"' : '' ?>>
                            <?php if ($key === $titleKey) : ?>
                                <a href="<?= e(admin_url($entity . '/' . (int) $r['id'] . '/edit')) ?>"><?= Crud::cell($entity, $key, $r, $def) ?></a>
                            <?php else : ?>
                                <?= Crud::cell($entity, $key, $r, $def) ?>
                            <?php endif; ?>
                        </td>
                    <?php endforeach; ?>
                    <td class="pa-col-actions">
                        <a class="pa-icon-btn" href="<?= e(admin_url($entity . '/' . (int) $r['id'] . '/edit')) ?>" title="ویرایش" aria-label="ویرایش"><?= icon('edit', 16) ?></a>
                        <?php if (isset($def['view']) && isset($r['slug'])) : ?>
                            <a class="pa-icon-btn" href="<?= e(url($def['view'] . rawurlencode((string) $r['slug']))) ?>" target="_blank" rel="noopener" title="مشاهده" aria-label="مشاهده"><?= icon('external', 16) ?></a>
                        <?php endif; ?>
                        <form method="post" action="<?= e(admin_url($entity . '/' . (int) $r['id'] . '/delete')) ?>" class="pa-inline" data-confirm="از حذف این مورد اطمینان دارید؟ این عمل قابل بازگشت نیست.">
                            <?= Csrf::field() ?>
                            <button type="submit" class="pa-icon-btn pa-icon-btn--danger" title="حذف" aria-label="حذف"><?= icon('trash', 16) ?></button>
                        </form>
                    </td>
                </tr>
            <?php endforeach; ?>
            <?php if (!$rows) : ?>
                <tr><td colspan="<?= count($def['list']) + 2 ?>" class="pa-muted pa-empty">موردی یافت نشد.</td></tr>
            <?php endif; ?>
            </tbody>
        </table>
    </div>
    <?php if ($sortable) : ?>
        <div class="pa-actions"><button type="submit" form="pa-sort-form" class="pa-btn pa-btn--ghost pa-btn--sm" data-sort-save disabled>ذخیره ترتیب</button></div>
    <?php endif; ?>
</div>

<?php if ($pages > 1) : ?>
    <nav class="pa-pager" aria-label="صفحه‌بندی">
        <?php for ($i = 1; $i <= $pages; $i++) : ?>
            <a href="<?= e(admin_url($entity) . '?page=' . $i . ($q !== '' ? '&q=' . rawurlencode($q) : '')) ?>"<?= $i === $page ? ' class="is-active" aria-current="page"' : '' ?>><?= e(fa_num($i)) ?></a>
        <?php endfor; ?>
    </nav>
<?php endif; ?>
