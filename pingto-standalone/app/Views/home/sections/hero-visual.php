<?php
/**
 * Hero visual — dual monitors comparing the connection before and after
 * Pingto. Pure HTML/CSS/SVG (no image requests); can be replaced by an
 * uploaded image from the homepage editor.
 */

$image = (string) opt('hero_image', '');
$overlays = opt_on('hero_overlays');

$panels = [
    'before' => ['label' => (string) opt('hero_before_label'), 'stats' => pt_lines((string) opt('hero_before_stats')), 'status' => (string) opt('hero_before_status')],
    'after'  => ['label' => (string) opt('hero_after_label'), 'stats' => pt_lines((string) opt('hero_after_stats')), 'status' => (string) opt('hero_after_status')],
];

$card = static function (string $state, array $data): void {
    ?>
    <div class="pt-stat-card pt-stat-card--<?= e($state) ?>">
        <?php if ($data['label'] !== '') : ?>
            <strong class="pt-stat-card__label"><?= e($data['label']) ?></strong>
        <?php endif; ?>
        <?php if ($data['stats']) : ?>
            <dl class="pt-stat-card__list">
                <?php foreach ($data['stats'] as $stat) : ?>
                    <div<?= preg_match('/ping|پینگ/iu', $stat[0]) ? ' class="is-secondary"' : '' ?>><dt dir="auto"><?= e($stat[0]) ?></dt><dd dir="auto"><?= e($stat[1]) ?></dd></div>
                <?php endforeach; ?>
            </dl>
        <?php endif; ?>
        <?php if ($data['status'] !== '') : ?>
            <span class="pt-stat-card__status"><i aria-hidden="true"></i><?= e($data['status']) ?></span>
        <?php endif; ?>
    </div>
    <?php
};

$graph = static function (string $state): void {
    if ($state === 'before') {
        echo '<svg class="pt-graph pt-graph--before" viewBox="0 0 160 40" preserveAspectRatio="none" aria-hidden="true"><polyline pathLength="1" points="0,26 6,14 11,30 16,9 22,27 27,17 32,35 37,6 43,29 48,19 54,37 59,11 65,31 70,15 76,33 81,8 87,28 92,18 98,36 103,12 109,30 114,21 120,34 125,7 131,26 136,16 142,33 147,10 153,28 160,18"/></svg>';
    } else {
        echo '<svg class="pt-graph pt-graph--after" viewBox="0 0 160 40" preserveAspectRatio="none" aria-hidden="true"><path pathLength="1" d="M0 22C12 20 20 23 32 21S52 19 64 21 84 23 96 21 116 19 128 21 148 22 160 20"/></svg>';
    }
};

if ($image !== '' && upload_url($image) !== '') :
    ?>
    <div class="pt-hv pt-hv--image">
        <div class="pt-hv__glow" aria-hidden="true"></div>
        <?= pt_img($image, (string) opt('hero_title_1') . ' ' . (string) opt('hero_title_2'), ['class' => 'pt-hv__img', 'loading' => 'eager', 'sizes' => '(max-width: 1024px) 100vw, 640px']) ?>
        <?php if ($overlays) : ?>
            <div class="pt-hv__overlay pt-hv__overlay--before"><?php $card('before', $panels['before']); ?></div>
            <div class="pt-hv__overlay pt-hv__overlay--after"><?php $card('after', $panels['after']); ?></div>
        <?php endif; ?>
    </div>
    <?php
    return;
endif;
// Text alternative describing the comparison.
$alt = [];
foreach ($panels as $panel) {
    $alt[] = $panel['label'] . ': ' . implode('، ', array_map(static fn ($s) => trim($s[0] . ' ' . $s[1]), $panel['stats']));
}
?>
<div class="pt-hv" role="img" aria-label="<?= e(implode(' — ', $alt)) ?>">
    <div class="pt-hv__glow" aria-hidden="true"></div>

    <div class="pt-hv__monitors">
        <?php foreach (['before', 'after'] as $state) : ?>
            <div class="pt-monitor pt-monitor--<?= e($state) ?>">
                <div class="pt-monitor__frame">
                    <div class="pt-monitor__screen">
                        <div class="pt-scene pt-scene--<?= e($state) ?>" aria-hidden="true">
                            <svg class="pt-scene__city" viewBox="0 0 160 100" preserveAspectRatio="xMidYMax slice">
                                <path class="pt-scene__far" d="M0 100V58h8v-9h7v14h6V44h9v10h5V38h10v22h6V50h8v-8h6v18h7V46h11v12h6V35h9v20h7V47h8v13h6V40h10v16h6V49h25v51Z"/>
                                <path class="pt-scene__near" d="M0 100V70h10V60h12v16h8V64h14v12h6V68h10v32Zm104 0V66h10V56h14v14h8V61h12v10h12v29Z"/>
                                <path class="pt-scene__ground" d="M0 100V86c30-4 55-5 80-5s50 1 80 5v14Z"/>
                                <g class="pt-scene__player">
                                    <circle cx="80" cy="66" r="3.4"/>
                                    <path d="M74.5 71.5c1.5-1.6 3.3-2.3 5.5-2.3s4 .7 5.5 2.3L87 84h-14Z"/>
                                    <path d="M84 74l13-4.5 .8 2-12.8 5Z"/>
                                </g>
                            </svg>
                            <span class="pt-scene__light"></span>
                        </div>
                        <?php
                        if ($overlays) {
                            $card($state, $panels[$state]);
                        }
                        $graph($state);
                        ?>
                    </div>
                </div>
                <div class="pt-monitor__stand" aria-hidden="true"></div>
            </div>
        <?php endforeach; ?>
    </div>

    <svg class="pt-hv__gamer" viewBox="0 0 400 300" aria-hidden="true">
        <defs>
            <linearGradient id="pt-rim" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0" stop-color="#ff3d6e"/>
                <stop offset=".5" stop-color="#7c5cff"/>
                <stop offset="1" stop-color="#27c6ff"/>
            </linearGradient>
            <radialGradient id="pt-head" cx=".5" cy=".3" r=".75">
                <stop offset="0" stop-color="#1b2440"/>
                <stop offset="1" stop-color="#05070f"/>
            </radialGradient>
        </defs>
        <path class="pt-gamer__chair" d="M88 300c0-118 38-178 112-178s112 60 112 178Z" fill="#070b19" stroke="url(#pt-rim)" stroke-width="2.5"/>
        <path d="M112 300c4-62 36-92 88-92s84 30 88 92Z" fill="#04060d"/>
        <rect x="186" y="186" width="28" height="30" rx="8" fill="#05070f"/>
        <ellipse cx="200" cy="150" rx="50" ry="58" fill="url(#pt-head)"/>
        <path d="M150 150c0-44 22-72 50-72s50 28 50 72" fill="none" stroke="#141b30" stroke-width="12" stroke-linecap="round"/>
        <path d="M152 140c2-38 22-60 48-60s46 22 48 60" fill="none" stroke="#2f7bff" stroke-width="2" stroke-linecap="round" opacity=".85"/>
        <rect x="136" y="128" width="26" height="54" rx="12" fill="#0b1122" stroke="#2f7bff" stroke-width="2"/>
        <rect x="238" y="128" width="26" height="54" rx="12" fill="#0b1122" stroke="#27c6ff" stroke-width="2"/>
        <path d="M140 176c-10 8-12 18-8 26" fill="none" stroke="#141b30" stroke-width="4" stroke-linecap="round"/>
    </svg>

    <div class="pt-hv__desk" aria-hidden="true">
        <span class="pt-hv__keyboard"></span>
        <span class="pt-hv__mouse"></span>
    </div>
</div>
