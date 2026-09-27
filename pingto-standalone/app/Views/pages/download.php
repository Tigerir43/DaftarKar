<?php
/**
 * /download — current version, requirements, installation guide, changelog.
 *
 * @var ?array $release
 * @var array  $releases
 * @var array  $faqs
 */

$reqs = pt_lines((string) opt('dl_requirements'));
$guide = pt_lines((string) opt('dl_guide'));
page_banner((string) opt('dl_page_title', 'دانلود پینگتو'), (string) opt('dl_page_text'));
partial('home/sections/download', ['release' => $release]);
?>
<section class="pt-section pt-section--tight">
    <div class="pt-container pt-dl-grid">
        <?php if ($reqs) : ?>
            <div class="pt-card pt-dl-box"<?= reveal() ?>>
                <h2 class="pt-dl-box__title"><?= icon('cpu', 22) ?>حداقل سیستم مورد نیاز</h2>
                <dl class="pt-dl-reqs">
                    <?php foreach ($reqs as $r) : ?>
                        <div><dt><?= e($r[0]) ?></dt><dd dir="auto"><?= e($r[1]) ?></dd></div>
                    <?php endforeach; ?>
                </dl>
            </div>
        <?php endif; ?>

        <?php if ($guide) : ?>
            <div class="pt-card pt-dl-box" id="guide"<?= reveal(1) ?>>
                <h2 class="pt-dl-box__title"><?= icon('book', 22) ?><?= e((string) opt('dl_guide_title', 'راهنمای نصب')) ?></h2>
                <ol class="pt-dl-guide">
                    <?php foreach ($guide as $i => $g) : ?>
                        <li><span class="pt-dl-guide__n"><?= e(fa_num($i + 1)) ?></span><p><?= e($g[0] . ($g[1] !== '' ? ' | ' . $g[1] : '')) ?></p></li>
                    <?php endforeach; ?>
                </ol>
                <?php if (opt('dl_note')) : ?>
                    <p class="pt-dl-note"><?= icon('shield', 18) ?><span><?= e((string) opt('dl_note')) ?></span></p>
                <?php endif; ?>
            </div>
        <?php endif; ?>
    </div>
</section>

<section class="pt-section pt-section--tight">
    <div class="pt-container">
        <?php partial('partials/steps', ['heading' => 'h2']); ?>
    </div>
</section>

<?php if ($releases) : ?>
<section class="pt-section pt-section--tight" id="changelog">
    <div class="pt-container">
        <?php section_head('تاریخچه نسخه‌ها', 'تغییرات نسخه‌ها', ''); ?>
        <ol class="pt-releases">
            <?php foreach ($releases as $i => $r) : ?>
                <li class="pt-release pt-card<?= (int) $r['is_current'] === 1 ? ' is-current' : '' ?>"<?= reveal(min($i + 1, 6)) ?>>
                    <div class="pt-release__head">
                        <strong dir="ltr">v<?= e($r['version']) ?></strong>
                        <?php if ((int) $r['is_current'] === 1) : ?><span class="pt-tag">نسخه فعلی</span><?php endif; ?>
                        <time datetime="<?= e($r['release_date']) ?>"><?= e(fa_date($r['release_date'])) ?></time>
                    </div>
                    <?php $lines = pt_lines((string) $r['changelog']); if ($lines) : ?>
                        <ul class="pt-release__list">
                            <?php foreach ($lines as $l) : ?><li><?= e($l[0] . ($l[1] !== '' ? ' | ' . $l[1] : '')) ?></li><?php endforeach; ?>
                        </ul>
                    <?php endif; ?>
                </li>
            <?php endforeach; ?>
        </ol>
    </div>
</section>
<?php endif; ?>

<section class="pt-section pt-section--tight pt-download-page__notes">
    <div class="pt-container">
        <ul class="pt-download-notes">
            <li class="pt-card">
                <?php icon_badge('user-plus', 'blue', 22); ?>
                <div>
                    <h2>حساب کاربری داخل نرم‌افزار</h2>
                    <p>برای استفاده از پینگتو نیازی به ثبت‌نام در وب‌سایت نیست. ثبت‌نام، خرید و مدیریت اشتراک کاملاً داخل نرم‌افزار انجام می‌شود.</p>
                </div>
            </li>
            <li class="pt-card">
                <?php icon_badge('gift', 'green', 22); ?>
                <div>
                    <h2>اشتراک رایگان خودکار</h2>
                    <p><?= e((string) opt('hero_note_trial')) ?></p>
                </div>
            </li>
            <li class="pt-card">
                <?php icon_badge('book', 'purple', 22); ?>
                <div>
                    <h2>آموزش‌های گام‌به‌گام</h2>
                    <p><a href="<?= e(url('tutorials')) ?>">مشاهده آموزش نصب و استفاده</a></p>
                </div>
            </li>
        </ul>
    </div>
</section>

<?php partial('home/sections/faq', ['faqs' => $faqs]); ?>
