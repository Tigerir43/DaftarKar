<?php
/**
 * Server network explanation — animated route map, network stats and
 * server locations.
 */

$labels = array_pad(array_map('trim', preg_split('/[,،]/u', (string) opt('map_labels')) ?: []), 3, '');
$stats = array_filter((array) opt('network_stats', []), static fn ($s) => !empty($s['value']) || !empty($s['label']));
$servers = array_filter((array) opt('network_servers', []), static fn ($s) => !empty($s['name']));

// Map nodes: x = longitude + 180, y = 85 - latitude (viewBox 360×150).
$nodes = [
    'eu'   => [188.7, 34.9, $labels[0]],
    'us'   => [103, 46, $labels[1]],
    'asia' => [284, 83.7, $labels[2]],
];
$user = [232, 52];
$hub = [200, 76];
$routes = [
    [$user, $hub, [226, 70], 'is-user'],
    [$hub, $nodes['eu'], [180, 58], 'is-green'],
    [$hub, $nodes['us'], [145, 30], ''],
    [$hub, $nodes['asia'], [245, 108], 'is-purple'],
];
$pos = static fn (array $p): string => 'left:' . round($p[0] / 3.6, 2) . '%;top:' . round($p[1] / 1.5, 2) . '%';
?>
<section class="pt-section pt-network" id="network">
    <div class="pt-container">
        <div class="pt-how__panel">
            <div class="pt-how__grid">
                <div class="pt-how__content">
                    <?php section_head((string) opt('network_eyebrow'), (string) opt('network_title'), (string) opt('network_text'), 'start'); ?>
                    <div<?= reveal(2) ?>>
                        <?php checklist((string) opt('network_points')); ?>
                    </div>
                    <?php if ($stats) : ?>
                        <dl class="pt-net-stats"<?= reveal(3) ?>>
                            <?php foreach ($stats as $s) : ?>
                                <div><dt><?= e((string) ($s['label'] ?? '')) ?></dt><dd><?= e((string) ($s['value'] ?? '')) ?></dd></div>
                            <?php endforeach; ?>
                        </dl>
                    <?php endif; ?>
                </div>

                <div class="pt-how__map"<?= reveal(1) ?>>
                    <div class="pt-map" aria-hidden="true">
                        <svg class="pt-map__svg" viewBox="0 0 360 150">
                            <defs>
                                <pattern id="pt-dots" width="2.6" height="2.6" patternUnits="userSpaceOnUse">
                                    <circle cx="1.3" cy="1.3" r=".62"/>
                                </pattern>
                            </defs>
                            <?php partial('home/sections/world-land'); ?>
                            <?php
                            foreach ($routes as $r) {
                                $d = sprintf('M%s %sQ%s %s %s %s', $r[0][0], $r[0][1], $r[2][0], $r[2][1], $r[1][0], $r[1][1]);
                                printf('<path class="pt-map__route %1$s" d="%2$s"/><path class="pt-map__flow %1$s" d="%2$s"/>', e($r[3]), e($d));
                            }
                            foreach ($nodes as $n) {
                                printf('<circle class="pt-map__node" cx="%1$s" cy="%2$s" r="2.2"/><circle class="pt-map__ping" cx="%1$s" cy="%2$s" r="2.2"/>', e((string) $n[0]), e((string) $n[1]));
                            }
                            printf('<circle class="pt-map__node is-user" cx="%1$s" cy="%2$s" r="2.4"/><circle class="pt-map__ping is-user" cx="%1$s" cy="%2$s" r="2.4"/>', e((string) $user[0]), e((string) $user[1]));
                            ?>
                        </svg>

                        <?php foreach ($nodes as $key => $n) : ?>
                            <?php if ($n[2] !== '') : ?>
                                <span class="pt-map__label pt-map__label--<?= e($key) ?>" style="<?= e($pos($n)) ?>"><?= e($n[2]) ?></span>
                            <?php endif; ?>
                        <?php endforeach; ?>

                        <?php if (opt('map_label_user')) : ?>
                            <span class="pt-map__label pt-map__label--user" style="<?= e($pos($user)) ?>"><?= e((string) opt('map_label_user')) ?></span>
                        <?php endif; ?>

                        <span class="pt-map__hub" style="<?= e($pos($hub)) ?>"><?= logo_mark(40) ?></span>
                    </div>
                </div>
            </div>
        </div>

        <?php if ($servers) : ?>
            <ul class="pt-servers">
                <?php $i = 0; foreach ($servers as $s) : ?>
                    <li class="pt-server pt-card"<?= reveal(min(++$i, 6)) ?>>
                        <span class="pt-flag pt-flag--<?= e((string) ($s['flag'] ?? 'de')) ?>" aria-hidden="true"></span>
                        <div>
                            <strong><?= e((string) $s['name']) ?></strong>
                            <?php if (!empty($s['note'])) : ?>
                                <span><?= e((string) $s['note']) ?></span>
                            <?php endif; ?>
                        </div>
                        <span class="pt-signal pt-signal--4" aria-hidden="true"><i></i><i></i><i></i><i></i></span>
                    </li>
                <?php endforeach; ?>
            </ul>
        <?php endif; ?>
    </div>
</section>
