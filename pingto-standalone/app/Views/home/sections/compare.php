<?php
/**
 * Before / after comparison — jitter & packet loss first, ping secondary.
 */

$items = array_filter((array) opt('compare_items', []), static fn ($i) => !empty($i['label']));
$note = (string) opt('compare_note');
?>
<section class="pt-section pt-compare" id="stability">
    <div class="pt-container pt-compare__grid">
        <div class="pt-compare__content">
            <?php section_head((string) opt('compare_eyebrow'), (string) opt('compare_title'), (string) opt('compare_text'), 'start'); ?>
            <div<?= reveal(2) ?>>
                <?php checklist((string) opt('compare_points')); ?>
            </div>
        </div>

        <?php if ($items) : ?>
            <div class="pt-compare__panel pt-card"<?= reveal(1) ?>>
                <div class="pt-compare__legend">
                    <span class="is-before"><i aria-hidden="true"></i><?= e((string) opt('hero_before_label')) ?></span>
                    <span class="is-after"><i aria-hidden="true"></i><?= e((string) opt('hero_after_label')) ?></span>
                </div>

                <ul class="pt-metrics">
                    <?php foreach ($items as $item) : ?>
                        <?php $secondary = (string) ($item['secondary'] ?? '0') === '1'; ?>
                        <li class="pt-metric<?= $secondary ? ' is-secondary' : '' ?>">
                            <div class="pt-metric__head">
                                <div>
                                    <strong class="pt-metric__label"><?= e($item['label']) ?></strong>
                                    <?php if (!empty($item['hint'])) : ?>
                                        <span class="pt-metric__hint"><?= e($item['hint']) ?></span>
                                    <?php endif; ?>
                                </div>
                                <?php if ($secondary) : ?>
                                    <span class="pt-tag">مزیت جانبی</span>
                                <?php endif; ?>
                            </div>
                            <div class="pt-metric__bars">
                                <div class="pt-bar pt-bar--before" style="--w:<?= (int) ($item['before_pct'] ?? 0) ?>%">
                                    <span class="pt-bar__fill"></span>
                                    <span class="pt-bar__value" dir="auto"><?= e((string) ($item['before'] ?? '')) ?></span>
                                </div>
                                <div class="pt-bar pt-bar--after" style="--w:<?= (int) ($item['after_pct'] ?? 0) ?>%">
                                    <span class="pt-bar__fill"></span>
                                    <span class="pt-bar__value" dir="auto"><?= e((string) ($item['after'] ?? '')) ?></span>
                                </div>
                            </div>
                        </li>
                    <?php endforeach; ?>
                </ul>

                <?php if ($note !== '') : ?>
                    <p class="pt-compare__note"><?= e($note) ?></p>
                <?php endif; ?>
            </div>
        <?php endif; ?>
    </div>
</section>
