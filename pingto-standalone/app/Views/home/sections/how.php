<?php
/**
 * How Pingto works — technical pillars + onboarding steps.
 */

$pillars = array_filter((array) opt('how_pillars', []), static fn ($i) => !empty($i['title']));
?>
<section class="pt-section pt-how" id="how">
    <div class="pt-container">
        <div class="pt-how__panel pt-how__panel--flow">
            <?php section_head((string) opt('how_eyebrow'), (string) opt('how_title'), (string) opt('how_text')); ?>

            <?php if ($pillars) : ?>
                <ol class="pt-pillars pt-pillars--wide">
                    <?php $i = 0; foreach ($pillars as $item) : ?>
                        <?php if ($i > 0) : ?>
                            <li class="pt-pillars__arrow" aria-hidden="true"><?= icon('arrow-left', 20) ?></li>
                        <?php endif; ?>
                        <li class="pt-pillar"<?= reveal(++$i) ?>>
                            <?php icon_badge((string) ($item['icon'] ?? 'server'), 'blue', 22); ?>
                            <h3 class="pt-pillar__title"><?= e($item['title']) ?></h3>
                            <?php if (!empty($item['text'])) : ?>
                                <p class="pt-pillar__text"><?= e($item['text']) ?></p>
                            <?php endif; ?>
                        </li>
                    <?php endforeach; ?>
                </ol>
            <?php endif; ?>
        </div>

        <?php partial('partials/steps', ['heading' => 'h3']); ?>
    </div>
</section>
