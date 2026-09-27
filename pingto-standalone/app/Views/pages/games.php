<?php
/**
 * Supported games list.
 *
 * @var array $games
 */

page_banner('بازی‌های سازگار', 'پینگتو اتصال شما به سرورهای این بازی‌ها را پایدارتر می‌کند؛ کاهش جیتر و پکت لاست، و پینگ کمتر به‌عنوان مزیت جانبی.');
?>
<section class="pt-section pt-section--tight">
    <div class="pt-container">
        <ul class="pt-game-cards">
            <?php foreach ($games as $i => $g) : ?>
                <li class="pt-game-card pt-card"<?= reveal(min($i % 6 + 1, 6)) ?>>
                    <div class="pt-game-card__mark"><?php partial('partials/game-mark', ['g' => $g]); ?></div>
                    <h2 class="pt-game-card__title"><a href="<?= e(url('games/' . rawurlencode((string) $g['slug']))) ?>"><?= e($g['name']) ?></a></h2>
                    <?php if ($g['short_description'] !== '') : ?>
                        <p class="pt-game-card__text"><?= e($g['short_description']) ?></p>
                    <?php endif; ?>
                </li>
            <?php endforeach; ?>
        </ul>
        <p class="pt-games-page__more"><?= e((string) opt('games_more')) ?></p>
    </div>
</section>
<?php partial('home/sections/download', ['release' => \App\Models\Content::currentDownload()]); ?>
