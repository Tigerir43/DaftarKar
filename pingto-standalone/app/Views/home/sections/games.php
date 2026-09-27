<?php
/**
 * Supported games strip (games come from the Game manager).
 *
 * @var array $games
 */

if (!$games) {
    return;
}
$title = (string) opt('games_title');
$more = (string) opt('games_more');
?>
<section class="pt-games" id="games" aria-label="<?= e($title !== '' ? $title : 'بازی‌های سازگار') ?>">
    <div class="pt-container">
        <?php if ($title !== '') : ?>
            <h2 class="pt-games__title"<?= reveal() ?>><?= e($title) ?></h2>
        <?php endif; ?>

        <div class="pt-games__strip"<?= reveal(1) ?>>
            <?php if ($more !== '') : ?>
                <a class="pt-games__more" href="<?= e(url('games')) ?>">
                    <span class="pt-games__more-icon"><?= icon('gamepad', 26) ?></span>
                    <span><?= e($more) ?></span>
                </a>
            <?php endif; ?>

            <ul class="pt-games__list">
                <?php foreach ($games as $g) : ?>
                    <li class="pt-game">
                        <?php partial('partials/game-mark', ['g' => $g]); ?>
                    </li>
                <?php endforeach; ?>
            </ul>
        </div>
    </div>
</section>
