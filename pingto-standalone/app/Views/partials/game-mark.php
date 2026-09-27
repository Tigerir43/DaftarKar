<?php
/**
 * Game logo or typographic wordmark, linked to the game page.
 *
 * @var array $g
 */

$name = (string) $g['name'];
$style = in_array($g['style'] ?? 'bold', ['bold', 'italic', 'wide', 'stacked'], true) ? (string) $g['style'] : 'bold';
?>
<a class="pt-game__link" href="<?= e(url('games/' . rawurlencode((string) $g['slug']))) ?>" title="<?= e($name) ?>">
    <?php if (!empty($g['logo']) && upload_url((string) $g['logo']) !== '') : ?>
        <?= pt_img((string) $g['logo'], $name, ['class' => 'pt-game__logo']) ?>
    <?php elseif ($style === 'stacked' && str_contains($name, ' ')) : ?>
        <?php $p = (int) strrpos($name, ' '); ?>
        <span class="pt-wordmark pt-wordmark--stacked" lang="en">
            <small><?= e(substr($name, 0, $p)) ?></small>
            <span><?= e(substr($name, $p + 1)) ?></span>
        </span>
    <?php else : ?>
        <span class="pt-wordmark pt-wordmark--<?= e($style) ?>" lang="en"><?= e($name) ?></span>
    <?php endif; ?>
</a>
