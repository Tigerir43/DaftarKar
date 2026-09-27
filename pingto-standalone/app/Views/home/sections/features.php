<?php
/**
 * Feature cards (ordered: jitter, packet loss, stability, experience, ping).
 */

$items = array_filter((array) opt('features', []), static fn ($i) => !empty($i['title']));
if (!$items) {
    return;
}
?>
<section class="pt-section pt-features" id="features">
    <div class="pt-container">
        <?php if ((string) opt('features_title') === '') : ?>
            <h2 class="screen-reader-text">ویژگی‌های پینگتو</h2>
        <?php else : ?>
            <?php section_head('', (string) opt('features_title'), (string) opt('features_text')); ?>
        <?php endif; ?>

        <ul class="pt-features__grid" style="--pt-cols:<?= (int) min(6, count($items)) ?>">
            <?php $i = 0; foreach ($items as $item) : ?>
                <li class="pt-feature pt-tone--<?= e($item['tone'] ?? 'blue') ?>"<?= reveal($i++ % 6) ?>>
                    <?php icon_badge((string) ($item['icon'] ?? 'bolt'), (string) ($item['tone'] ?? 'blue')); ?>
                    <h3 class="pt-feature__title"><?= e($item['title']) ?></h3>
                    <?php if (!empty($item['text'])) : ?>
                        <p class="pt-feature__text"><?= e($item['text']) ?></p>
                    <?php endif; ?>
                </li>
            <?php endforeach; ?>
        </ul>
    </div>
</section>
