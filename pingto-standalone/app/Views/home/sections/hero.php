<?php
/**
 * Hero. Messaging order is deliberate: jitter → packet loss → stability →
 * better gaming experience, with lower ping last as a secondary benefit.
 * Above-the-fold content is not reveal-animated so the LCP paints at once.
 */

$badge = (string) opt('hero_badge');
$windows = (string) opt('hero_note_windows');
$trial = (string) opt('hero_note_trial');
$highlights = pt_lines((string) opt('hero_highlights'));
?>
<section class="pt-hero" id="home" aria-labelledby="pt-hero-title">
    <div class="pt-hero__bg" aria-hidden="true">
        <span class="pt-hero__grid-lines"></span>
    </div>

    <div class="pt-container pt-hero__grid">
        <div class="pt-hero__content">
            <?php if ($badge !== '') : ?>
                <p class="pt-pill pt-hero__badge">
                    <span class="pt-pulse" aria-hidden="true"></span>
                    <?= e($badge) ?>
                </p>
            <?php endif; ?>

            <h1 class="pt-hero__title" id="pt-hero-title">
                <span class="pt-hero__title-1"><?= e((string) opt('hero_title_1')) ?></span>
                <span class="pt-hero__title-2 pt-gradient-text"><?= e((string) opt('hero_title_2')) ?></span>
            </h1>

            <?php if (opt('hero_text')) : ?>
                <p class="pt-hero__text"><?= e((string) opt('hero_text')) ?></p>
            <?php endif; ?>

            <?php if ($highlights) : ?>
                <ul class="pt-hero__highlights" aria-label="مزیت‌های کلیدی به ترتیب اهمیت">
                    <?php
                    $last = count($highlights) - 1;
                    foreach ($highlights as $i => $hl) :
                        $secondary = $i === $last && $last >= 2;
                        ?>
                        <li class="<?= $secondary ? 'is-secondary' : 'is-primary' ?>">
                            <?= icon($secondary ? 'plus' : 'check', 14) ?>
                            <span><?= e($hl[0]) ?></span>
                        </li>
                    <?php endforeach; ?>
                </ul>
            <?php endif; ?>

            <div class="pt-hero__actions">
                <div class="pt-hero__cta">
                    <?php download_button('lg', '', '', 'pt-hero__download'); ?>
                    <?php if (opt_on('hero_secondary_show') && opt('hero_secondary_label')) : ?>
                        <a class="pt-btn pt-btn--ghost pt-btn--lg" href="<?= e_url(pt_link((string) opt('hero_secondary_url'))) ?>">
                            <?= e((string) opt('hero_secondary_label')) ?>
                        </a>
                    <?php endif; ?>
                </div>

                <?php if ($windows !== '' || $trial !== '') : ?>
                    <ul class="pt-hero__meta">
                        <?php if ($windows !== '') : ?>
                            <li><?= icon('windows', 16) ?><span><?= e($windows) ?></span></li>
                        <?php endif; ?>
                        <?php if ($trial !== '') : ?>
                            <li class="is-accent"><?= icon('gift', 16) ?><span><?= e($trial) ?></span></li>
                        <?php endif; ?>
                    </ul>
                <?php endif; ?>
            </div>
        </div>

        <div class="pt-hero__visual">
            <?php partial('home/sections/hero-visual'); ?>
        </div>
    </div>
</section>
