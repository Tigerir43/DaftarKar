<?php
/**
 * Single game page.
 *
 * @var array $g
 * @var array $others
 */

use App\Core\Sanitizer;

page_banner((string) $g['name'], (string) $g['short_description'], ['بازی‌های سازگار', url('games')]);
?>
<div class="pt-container pt-single">
    <article class="pt-article">
        <div class="pt-game-hero pt-card">
            <div class="pt-game-card__mark"><?php partial('partials/game-mark', ['g' => $g]); ?></div>
            <ul class="pt-checklist">
                <li><?= icon('check', 16) ?><span>کاهش جیتر در <?= e($g['name']) ?></span></li>
                <li><?= icon('check', 16) ?><span>کاهش پکت لاست و قطع‌ووصل</span></li>
                <li><?= icon('check', 16) ?><span>اتصال پایدار به سرورهای بازی</span></li>
                <li><?= icon('plus', 16) ?><span>پینگ کمتر به‌عنوان مزیت جانبی</span></li>
            </ul>
        </div>
        <div class="pt-entry"><?= Sanitizer::richText((string) $g['description']) ?></div>

        <aside class="pt-tutorial-cta pt-card" aria-label="دانلود پینگتو">
            <div>
                <h2><?= e($g['name']) ?> را پایدارتر بازی کنید</h2>
                <p><?= e((string) opt('hero_note_trial')) ?></p>
            </div>
            <?php download_button('md'); ?>
        </aside>

        <?php if ($others) : ?>
            <h2 class="pt-related-title">بازی‌های دیگر</h2>
            <ul class="pt-games__list pt-games__list--wrap">
                <?php foreach ($others as $o) : ?>
                    <li class="pt-game"><?php partial('partials/game-mark', ['g' => $o]); ?></li>
                <?php endforeach; ?>
            </ul>
        <?php endif; ?>
    </article>
</div>
