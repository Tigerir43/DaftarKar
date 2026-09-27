<?php
/**
 * Site header: logo, navigation, CTA and mobile drawer.
 *
 * @var string $context
 */

$items = array_filter((array) opt('menu_items', []), static fn ($i) => !empty($i['label']));
$ctaLabel = (string) opt('header_cta_label', '');
$ctaUrl = (string) opt('header_cta_url', '');
$current = $context ?? '';

$menu = static function (string $class) use ($items, $current): void {
    echo '<ul class="' . e($class) . '">';
    foreach ($items as $item) {
        $raw = (string) ($item['url'] ?? '');
        if ($raw === '#contact' && !pt_has_contact()) {
            continue;
        }
        $href = pt_link($raw);
        $active = ($raw === '{home}' && $current === 'home')
            || ($raw === '{tutorials}' && in_array($current, ['tutorials', 'tutorial'], true))
            || ($raw === '{download}' && $current === 'download')
            || ($raw === '{games}' && in_array($current, ['games', 'game'], true));
        printf(
            '<li class="menu-item%s"><a href="%s"%s>%s</a></li>',
            $active ? ' current-menu-item' : '',
            e_url($href),
            $active ? ' aria-current="page"' : '',
            e((string) $item['label'])
        );
    }
    echo '</ul>';
};
?>
<header class="pt-header" data-header>
    <div class="pt-container pt-header__inner">
        <?php pt_logo('header'); ?>

        <nav class="pt-nav" aria-label="منوی اصلی">
            <?php $menu('pt-menu'); ?>
        </nav>

        <div class="pt-header__actions">
            <?php if ($ctaLabel !== '') : ?>
                <?php download_button('sm', $ctaLabel, $ctaUrl, 'pt-header__cta'); ?>
            <?php endif; ?>
            <button class="pt-burger" type="button" aria-controls="pt-drawer" aria-expanded="false" data-drawer-toggle>
                <span class="screen-reader-text">باز کردن منو</span>
                <span class="pt-burger__lines" aria-hidden="true"><span></span><span></span><span></span></span>
            </button>
        </div>
    </div>
</header>

<div class="pt-drawer" id="pt-drawer" data-drawer inert>
    <div class="pt-drawer__overlay" data-drawer-close></div>
    <div class="pt-drawer__panel" role="dialog" aria-modal="true" aria-label="منو">
        <div class="pt-drawer__head">
            <?php pt_logo('drawer'); ?>
            <button class="pt-drawer__close" type="button" data-drawer-close>
                <span class="screen-reader-text">بستن منو</span>
                <?= icon('close', 22) ?>
            </button>
        </div>
        <nav aria-label="منوی موبایل">
            <?php $menu('pt-drawer__menu'); ?>
        </nav>
        <div class="pt-drawer__foot">
            <?php download_button('md', '', '', 'pt-btn--block'); ?>
            <?php if (opt('hero_note_trial')) : ?>
                <p class="pt-drawer__note"><?= icon('gift', 16) ?><?= e((string) opt('hero_note_trial')) ?></p>
            <?php endif; ?>
            <?php social_links('pt-social pt-social--center'); ?>
        </div>
    </div>
</div>
