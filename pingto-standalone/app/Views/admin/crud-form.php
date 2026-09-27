<?php
/**
 * Generic entity form.
 *
 * @var string $entity
 * @var array  $def
 * @var ?array $row
 * @var array  $values
 */

use App\Core\Csrf;
use App\Core\Form;
?>
<div class="pa-head">
    <h1><?= e(($row ? 'ویرایش ' : 'افزودن ') . $def['singular']) ?></h1>
    <div class="pa-head__tools">
        <?php if ($row && isset($def['view']) && isset($row['slug'])) : ?>
            <a class="pa-btn pa-btn--ghost pa-btn--sm" href="<?= e(url($def['view'] . rawurlencode((string) $row['slug']))) ?>" target="_blank" rel="noopener"><?= icon('external', 16) ?>مشاهده</a>
        <?php endif; ?>
        <a class="pa-btn pa-btn--ghost pa-btn--sm" href="<?= e(admin_url($entity)) ?>">بازگشت به فهرست</a>
    </div>
</div>

<form method="post" action="<?= e(admin_url($entity . '/save')) ?>" enctype="multipart/form-data" class="pa-card pa-form" data-dirty-guard>
    <?= Csrf::field() ?>
    <input type="hidden" name="id" value="<?= (int) ($row['id'] ?? 0) ?>">
    <?php foreach ($def['fields'] as $key => $f) : ?>
        <?= Form::field($key, $f, $values[$key] ?? '') ?>
    <?php endforeach; ?>
    <div class="pa-actions pa-actions--sticky">
        <button type="submit" class="pa-btn pa-btn--primary">ذخیره</button>
        <a class="pa-btn pa-btn--ghost" href="<?= e(admin_url($entity)) ?>">انصراف</a>
    </div>
</form>
