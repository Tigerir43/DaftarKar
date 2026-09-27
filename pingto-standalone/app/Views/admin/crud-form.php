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
<div class="ad-head">
    <h1><?= e(($row ? 'ویرایش ' : 'افزودن ') . $def['singular']) ?></h1>
    <div class="ad-head__tools">
        <?php if ($row && isset($def['view']) && isset($row['slug'])) : ?>
            <a class="ad-btn ad-btn--ghost ad-btn--sm" href="<?= e(url($def['view'] . rawurlencode((string) $row['slug']))) ?>" target="_blank" rel="noopener"><?= icon('external', 16) ?>مشاهده</a>
        <?php endif; ?>
        <a class="ad-btn ad-btn--ghost ad-btn--sm" href="<?= e(admin_url($entity)) ?>">بازگشت به فهرست</a>
    </div>
</div>

<form method="post" action="<?= e(admin_url($entity . '/save')) ?>" enctype="multipart/form-data" class="ad-card ad-form" data-dirty-guard>
    <?= Csrf::field() ?>
    <input type="hidden" name="id" value="<?= (int) ($row['id'] ?? 0) ?>">
    <?php foreach ($def['fields'] as $key => $f) : ?>
        <?= Form::field($key, $f, $values[$key] ?? '') ?>
    <?php endforeach; ?>
    <div class="ad-actions ad-actions--sticky">
        <button type="submit" class="ad-btn ad-btn--primary">ذخیره</button>
        <a class="ad-btn ad-btn--ghost" href="<?= e(admin_url($entity)) ?>">انصراف</a>
    </div>
</form>
