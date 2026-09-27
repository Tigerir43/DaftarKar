<?php
/**
 * Tutorials archive / category archive with search and pagination.
 *
 * @var ?array $category
 * @var array  $categories
 * @var array  $items
 * @var int    $page
 * @var int    $pages
 * @var string $q
 * @var string $base
 */

if ($category) {
    page_banner((string) $category['name'], (string) $category['description'], ['آموزش‌ها', url('tutorials')]);
} else {
    page_banner('آموزش‌ها', 'راهنمای نصب، تنظیم و استفاده از پینگتو برای اتصال پایدارتر در بازی‌ها.');
}
$current = (int) ($category['id'] ?? 0);
$visibleCats = array_filter($categories, static fn ($c) => (int) $c['total'] > 0);
?>
<div class="pt-container">
    <div class="pt-archive-tools">
        <?php if ($visibleCats) : ?>
            <nav class="pt-chips" aria-label="دسته‌های آموزش">
                <a class="pt-chip<?= $current ? '' : ' is-active' ?>" href="<?= e(url('tutorials')) ?>"<?= $current ? '' : ' aria-current="page"' ?>>همه</a>
                <?php foreach ($visibleCats as $c) : ?>
                    <?php $is = $current === (int) $c['id']; ?>
                    <a class="pt-chip<?= $is ? ' is-active' : '' ?>" href="<?= e(url('tutorials/category/' . rawurlencode((string) $c['slug']))) ?>"<?= $is ? ' aria-current="page"' : '' ?>><?= e($c['name']) ?></a>
                <?php endforeach; ?>
            </nav>
        <?php endif; ?>
        <form class="pt-search-form" role="search" method="get" action="<?= e(url('tutorials')) ?>">
            <label class="screen-reader-text" for="pt-s">جستجو در آموزش‌ها</label>
            <input class="pt-search-form__input" id="pt-s" type="search" name="q" value="<?= e($q) ?>" placeholder="جستجو در آموزش‌ها…" maxlength="80">
            <button class="pt-search-form__btn" type="submit" aria-label="جستجو"><?= icon('search', 18) ?></button>
        </form>
    </div>
</div>

<section class="pt-section pt-section--tight">
    <div class="pt-container">
        <?php if (!$items) : ?>
            <div class="pt-empty">
                <span class="pt-empty__icon"><?= icon('search', 30) ?></span>
                <p><?= $q !== '' ? 'نتیجه‌ای برای جستجوی شما پیدا نشد.' : 'هنوز آموزشی منتشر نشده است.' ?></p>
            </div>
        <?php else : ?>
            <div class="pt-posts">
                <?php foreach ($items as $t) : ?>
                    <?php $link = url('tutorials/' . rawurlencode((string) $t['slug'])); ?>
                    <article class="pt-post-card pt-card"<?= reveal() ?>>
                        <a class="pt-post-card__media" href="<?= e($link) ?>" tabindex="-1" aria-hidden="true">
                            <?php if ($t['cover'] !== '' && upload_url((string) $t['cover']) !== '') : ?>
                                <?= pt_img((string) $t['cover'], (string) $t['title']) ?>
                            <?php else : ?>
                                <span class="pt-post-card__placeholder"><?= logo_mark(56) ?></span>
                            <?php endif; ?>
                        </a>
                        <div class="pt-post-card__body">
                            <ul class="pt-meta">
                                <li><?= icon('calendar', 15) ?><time datetime="<?= e(date('c', (int) strtotime((string) $t['published_at']))) ?>"><?= e(fa_date((string) $t['published_at'])) ?></time></li>
                                <?php if ($t['category_slug']) : ?>
                                    <li><?= icon('folder', 15) ?><a href="<?= e(url('tutorials/category/' . rawurlencode((string) $t['category_slug']))) ?>"><?= e($t['category_name']) ?></a></li>
                                <?php endif; ?>
                            </ul>
                            <h2 class="pt-post-card__title"><a href="<?= e($link) ?>"><?= e($t['title']) ?></a></h2>
                            <?php if ($t['excerpt'] !== '') : ?>
                                <p class="pt-post-card__excerpt"><?= e($t['excerpt']) ?></p>
                            <?php endif; ?>
                            <a class="pt-post-card__more" href="<?= e($link) ?>">ادامه مطلب <?= icon('arrow-left', 16) ?><span class="screen-reader-text"><?= e($t['title']) ?></span></a>
                        </div>
                    </article>
                <?php endforeach; ?>
            </div>

            <?php if ($pages > 1) : ?>
                <nav class="pt-pagination" aria-label="صفحه‌بندی">
                    <div class="nav-links">
                        <?php for ($i = 1; $i <= $pages; $i++) : ?>
                            <?php $href = url($base) . ($i > 1 ? '?page=' . $i : '') . ($q !== '' ? ($i > 1 ? '&' : '?') . 'q=' . rawurlencode($q) : ''); ?>
                            <?php if ($i === $page) : ?>
                                <span class="page-numbers current" aria-current="page"><?= e(fa_num($i)) ?></span>
                            <?php else : ?>
                                <a class="page-numbers" href="<?= e($href) ?>"><?= e(fa_num($i)) ?></a>
                            <?php endif; ?>
                        <?php endfor; ?>
                    </div>
                </nav>
            <?php endif; ?>
        <?php endif; ?>
    </div>
</section>
