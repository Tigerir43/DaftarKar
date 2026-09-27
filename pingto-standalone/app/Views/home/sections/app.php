<?php
/**
 * Application showcase — interactive, code-built preview of the Pingto
 * desktop app (or an uploaded screenshot).
 */

$shot = (string) opt('app_image', '');
$servers = [
    ['de', 'آلمان — فرانکفورت', 32, 4],
    ['nl', 'هلند — آمستردام', 41, 4],
    ['fr', 'فرانسه — پاریس', 48, 3],
    ['tr', 'ترکیه — استانبول', 28, 4],
    ['sg', 'سنگاپور', 68, 3],
];
?>
<section class="pt-section pt-app-section" id="app">
    <div class="pt-container pt-app-section__grid">
        <div class="pt-app-section__content">
            <?php section_head((string) opt('app_eyebrow'), (string) opt('app_title'), (string) opt('app_text'), 'start'); ?>
            <div<?= reveal(2) ?>>
                <?php checklist((string) opt('app_points')); ?>
                <div class="pt-app-section__cta">
                    <?php download_button('md'); ?>
                </div>
            </div>
        </div>

        <div class="pt-app-section__visual"<?= reveal(1) ?>>
            <?php if ($shot !== '' && upload_url($shot) !== '') : ?>
                <div class="pt-app-shot"><?= pt_img($shot, (string) opt('app_title')) ?></div>
            <?php else : ?>
                <div class="pt-app" data-app>
                    <div class="pt-app__bar">
                        <span class="pt-app__win" aria-hidden="true"><i></i><i></i><i></i></span>
                        <span class="pt-app__brand"><?= logo_mark(22) ?><?= e((string) opt('logo_text', 'پینگتو')) ?></span>
                    </div>

                    <div class="pt-app__body">
                        <div class="pt-app__main">
                            <div class="pt-app__game">
                                <span>بازی انتخاب‌شده</span>
                                <strong lang="en">Valorant</strong>
                            </div>

                            <button type="button" class="pt-app__power" aria-pressed="true" data-app-power>
                                <span class="screen-reader-text">اتصال / قطع (پیش‌نمایش)</span>
                                <span class="pt-app__ring" aria-hidden="true"></span>
                                <?= icon('power', 34) ?>
                            </button>

                            <div class="pt-app__status" aria-live="polite">
                                <strong data-on="متصل و بهینه" data-off="قطع">متصل و بهینه</strong>
                                <span data-app-server><?= e($servers[3][1]) ?></span>
                            </div>

                            <dl class="pt-app__stats">
                                <div><dt>Jitter</dt><dd data-app-stat="2 ms">2 ms</dd></div>
                                <div><dt>Loss</dt><dd data-app-stat="0%">0%</dd></div>
                                <div><dt>Ping</dt><dd data-app-stat="28 ms">28 ms</dd></div>
                            </dl>
                        </div>

                        <div class="pt-app__servers">
                            <span class="pt-app__servers-title">سرورها</span>
                            <ul>
                                <?php foreach ($servers as $i => $s) : ?>
                                    <li>
                                        <button type="button" class="pt-app__server<?= $i === 3 ? ' is-active' : '' ?>" aria-pressed="<?= $i === 3 ? 'true' : 'false' ?>" data-app-server-btn data-ping="<?= (int) $s[2] ?>">
                                            <span class="pt-flag pt-flag--<?= e($s[0]) ?>" aria-hidden="true"></span>
                                            <span class="pt-app__server-name"><?= e($s[1]) ?></span>
                                            <span class="pt-app__server-ms" dir="ltr"><?= (int) $s[2] ?> ms</span>
                                            <span class="pt-signal pt-signal--<?= (int) $s[3] ?>" aria-hidden="true"><i></i><i></i><i></i><i></i></span>
                                        </button>
                                    </li>
                                <?php endforeach; ?>
                            </ul>
                        </div>

                        <nav class="pt-app__side" aria-hidden="true">
                            <span class="is-active"><?= icon('home', 18) ?></span>
                            <span><?= icon('globe', 18) ?></span>
                            <span><?= icon('gamepad', 18) ?></span>
                            <span><?= icon('user', 18) ?></span>
                            <span><?= icon('sliders', 18) ?></span>
                        </nav>
                    </div>
                </div>
            <?php endif; ?>
        </div>
    </div>
</section>
