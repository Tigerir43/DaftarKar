<?php
/**
 * Download call-to-action with current release info.
 *
 * @var ?array $release
 */

$specs = array_filter([
    ['نسخه', (string) ($release['version'] ?? ''), 'badge'],
    ['حجم', (string) ($release['file_size'] ?? ''), 'download'],
    ['سیستم‌عامل', (string) opt('download_os'), 'windows'],
    ['تاریخ انتشار', fa_date($release['release_date'] ?? null), 'refresh'],
], static fn ($s) => $s[1] !== '');
$guide = (string) opt('guide_url');
$ctx = $GLOBALS['pt_view'] ?? '';
?>
<section class="pt-section pt-download" id="download">
    <div class="pt-container">
        <div class="pt-download__panel"<?= reveal() ?>>
            <div class="pt-download__beams" aria-hidden="true"></div>

            <div class="pt-download__content">
                <?php section_head((string) opt('download_eyebrow'), (string) opt('download_title'), (string) opt('download_text'), 'start'); ?>
                <?php checklist((string) opt('download_points'), 'pt-checklist--inline'); ?>

                <div class="pt-download__actions">
                    <?php download_button('lg'); ?>
                    <?php if ($ctx === 'download') : ?>
                        <a class="pt-btn pt-btn--ghost pt-btn--lg" href="#guide"><?= icon('book', 20) ?><span><?= e((string) opt('guide_label', 'راهنمای نصب')) ?></span></a>
                    <?php elseif ($guide !== '' && opt('guide_label')) : ?>
                        <a class="pt-btn pt-btn--ghost pt-btn--lg" href="<?= e_url(pt_link($guide)) ?>"><?= icon('book', 20) ?><span><?= e((string) opt('guide_label')) ?></span></a>
                    <?php endif; ?>
                </div>
            </div>

            <div class="pt-download__card">
                <div class="pt-download__os">
                    <span class="pt-download__os-icon"><?= icon('windows', 40) ?></span>
                    <div>
                        <strong>پینگتو برای ویندوز</strong>
                        <span>نسخه رسمی دسکتاپ</span>
                    </div>
                </div>

                <?php if ($specs) : ?>
                    <dl class="pt-download__specs">
                        <?php foreach ($specs as $spec) : ?>
                            <div>
                                <dt><?= icon($spec[2], 16) ?><?= e($spec[0]) ?></dt>
                                <dd><?= e($spec[1]) ?></dd>
                            </div>
                        <?php endforeach; ?>
                    </dl>
                <?php endif; ?>

                <?php if (opt('hero_note_trial')) : ?>
                    <p class="pt-download__trial"><?= icon('gift', 18) ?><span><?= e((string) opt('hero_note_trial')) ?></span></p>
                <?php endif; ?>
            </div>
        </div>
    </div>
</section>
