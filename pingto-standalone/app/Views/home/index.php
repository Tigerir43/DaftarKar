<?php
/**
 * Home page: landing sections in the order defined by the brief.
 *
 * @var array $faqs
 * @var array $games
 * @var ?array $release
 */

$sections = ['hero', 'features', 'compare', 'how', 'network', 'app', 'games', 'download', 'trust', 'faq'];

foreach ($sections as $section) {
    if (opt_on('show_' . $section)) {
        partial('home/sections/' . $section, ['faqs' => $faqs, 'games' => $games, 'release' => $release]);
    }
}
