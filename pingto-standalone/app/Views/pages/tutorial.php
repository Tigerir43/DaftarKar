<?php
/**
 * Single tutorial.
 *
 * @var array $t
 * @var array $adj
 */

use App\Core\Sanitizer;

page_banner((string) $t['title'], '', ['آموزش‌ها', url('tutorials')]);
?>
<div class="pt-container pt-single">
    <article class="pt-article">
        <ul class="pt-meta">
            <li><?= icon('calendar', 15) ?><time datetime="<?= e(date('c', (int) strtotime((string) $t['updated_at']))) ?>"><?= e(fa_date((string) $t['updated_at'])) ?></time></li>
            <?php if ($t['category_slug']) : ?>
                <li><?= icon('folder', 15) ?><a href="<?= e(url('tutorials/category/' . rawurlencode((string) $t['category_slug']))) ?>"><?= e($t['category_name']) ?></a></li>
            <?php endif; ?>
        </ul>

        <?php if ($t['cover'] !== '' && upload_url((string) $t['cover']) !== '') : ?>
            <figure class="pt-article__thumb"><?= pt_img((string) $t['cover'], (string) $t['title'], ['loading' => 'eager']) ?></figure>
        <?php endif; ?>

        <div class="pt-entry"><?= Sanitizer::richText((string) $t['content']) ?></div>

        <aside class="pt-tutorial-cta pt-card" aria-label="دانلود پینگتو">
            <div>
                <h2>آماده تجربه اتصال پایدارتر هستید؟</h2>
                <p><?= e((string) opt('hero_note_trial')) ?></p>
            </div>
            <?php download_button('md'); ?>
        </aside>

        <?php if ($adj['prev'] || $adj['next']) : ?>
            <nav class="navigation post-navigation pt-post-nav" aria-label="آموزش‌های دیگر">
                <div class="nav-links">
                    <?php if ($adj['prev']) : ?>
                        <div class="nav-previous"><a href="<?= e(url('tutorials/' . rawurlencode((string) $adj['prev']['slug']))) ?>" rel="prev"><span>آموزش قبلی</span><strong><?= e($adj['prev']['title']) ?></strong></a></div>
                    <?php endif; ?>
                    <?php if ($adj['next']) : ?>
                        <div class="nav-next"><a href="<?= e(url('tutorials/' . rawurlencode((string) $adj['next']['slug']))) ?>" rel="next"><span>آموزش بعدی</span><strong><?= e($adj['next']['title']) ?></strong></a></div>
                    <?php endif; ?>
                </div>
            </nav>
        <?php endif; ?>
    </article>
</div>
