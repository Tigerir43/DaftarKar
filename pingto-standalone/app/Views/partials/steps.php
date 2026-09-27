<?php
/**
 * Onboarding steps: install → account inside the app → free trial →
 * choose game/server → play. Used on the home and download pages.
 *
 * @var string $heading h2|h3
 */

$steps = array_filter((array) opt('steps', []), static fn ($i) => !empty($i['title']));
if (!$steps) {
    return;
}
$heading = ($heading ?? 'h3') === 'h2' ? 'h2' : 'h3';
$itemH = $heading === 'h2' ? 'h3' : 'h4';
?>
<div class="pt-steps" id="steps">
    <?php section_head('', (string) opt('steps_title'), (string) opt('steps_text'), 'center', $heading); ?>
    <ol class="pt-steps__list" style="--pt-steps:<?= count($steps) ?>">
        <?php $n = 0; foreach ($steps as $step) : ++$n; ?>
            <li class="pt-step"<?= reveal(min($n, 6)) ?>>
                <div class="pt-step__icon" aria-hidden="true">
                    <?= icon((string) ($step['icon'] ?? 'check'), 26) ?>
                    <span class="pt-step__num"><?= e(fa_num($n)) ?></span>
                </div>
                <<?= $itemH ?> class="pt-step__title">
                    <span class="screen-reader-text">مرحله <?= e(fa_num($n)) ?>:</span>
                    <?= e($step['title']) ?>
                </<?= $itemH ?>>
                <?php if (!empty($step['text'])) : ?>
                    <p class="pt-step__text"><?= e($step['text']) ?></p>
                <?php endif; ?>
            </li>
        <?php endforeach; ?>
    </ol>
</div>
