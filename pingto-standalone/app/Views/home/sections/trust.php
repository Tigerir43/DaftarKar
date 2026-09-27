<?php
/**
 * Trust signals.
 */

$items = array_filter((array) opt('trust_items', []), static fn ($i) => !empty($i['title']));
if (!$items) {
    return;
}
?>
<section class="pt-section pt-trust" id="trust">
    <div class="pt-container">
        <?php section_head((string) opt('trust_eyebrow'), (string) opt('trust_title'), (string) opt('trust_text')); ?>
        <ul class="pt-trust__grid">
            <?php $i = 0; foreach ($items as $item) : ?>
                <li class="pt-trust-card pt-card pt-tone--<?= e($item['tone'] ?? 'blue') ?>"<?= reveal(++$i) ?>>
                    <?php icon_badge((string) ($item['icon'] ?? 'shield'), (string) ($item['tone'] ?? 'blue'), 24); ?>
                    <h3 class="pt-trust-card__title"><?= e($item['title']) ?></h3>
                    <?php if (!empty($item['text'])) : ?>
                        <p class="pt-trust-card__text"><?= e($item['text']) ?></p>
                    <?php endif; ?>
                </li>
            <?php endforeach; ?>
        </ul>
    </div>
</section>
