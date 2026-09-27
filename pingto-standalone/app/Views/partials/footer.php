<?php
/**
 * Site footer: brand, link columns, contact, trust badges, copyright.
 */

use App\Core\Sanitizer;
use App\Models\Content;

$columns = array_filter((array) opt('footer_columns', []), static fn ($c) => !empty($c['title']) || !empty($c['links']));
$email = (string) opt('contact_email', '');
$phone = (string) opt('contact_phone', '');
$tg = (string) opt('contact_telegram', '');
$hours = (string) opt('contact_hours', '');
$address = (string) opt('contact_address', '');
// Badge code is sanitized on save AND on output (defence in depth).
$enamad = Sanitizer::badge((string) opt('enamad_code', ''));
$badges = Sanitizer::badge((string) opt('badges_code', ''));
$contact = pt_has_contact();
$trust = $enamad !== '' || $badges !== '';
$pages = Content::footerPages();
$fcols = count($columns) + ($contact ? 1 : 0) + ($trust ? 1 : 0);
?>
<footer class="pt-footer"<?= $contact ? '' : ' id="contact"' ?>>
    <div class="pt-footer__glow" aria-hidden="true"></div>
    <div class="pt-container">
        <div class="pt-footer__grid" style="--pt-fcols:<?= (int) max(1, $fcols) ?>">
            <div class="pt-footer__brand">
                <?php pt_logo('footer'); ?>
                <?php if (opt('footer_about')) : ?>
                    <p class="pt-footer__about"><?= e((string) opt('footer_about')) ?></p>
                <?php endif; ?>
                <?php social_links(); ?>
            </div>

            <?php foreach ($columns as $col) : ?>
                <nav class="pt-footer__col" aria-label="<?= e((string) ($col['title'] ?? '')) ?>">
                    <?php if (!empty($col['title'])) : ?>
                        <h2 class="pt-footer__title"><?= e($col['title']) ?></h2>
                    <?php endif; ?>
                    <ul class="pt-footer__links">
                        <?php foreach (pt_lines((string) ($col['links'] ?? '')) as $link) : ?>
                            <?php if ($link[1] === '#contact' && !$contact) {
                                continue;
                            } ?>
                            <li><a href="<?= e_url(pt_link($link[1])) ?>"><?= e($link[0]) ?></a></li>
                        <?php endforeach; ?>
                    </ul>
                </nav>
            <?php endforeach; ?>

            <?php if ($contact) : ?>
                <div class="pt-footer__col" id="contact">
                    <h2 class="pt-footer__title"><?= e((string) opt('contact_title', 'تماس با ما')) ?></h2>
                    <ul class="pt-footer__contact">
                        <?php if ($email !== '') : ?>
                            <li><?= icon('mail', 18) ?><a href="mailto:<?= e($email) ?>" dir="ltr"><?= e($email) ?></a></li>
                        <?php endif; ?>
                        <?php if ($phone !== '') : ?>
                            <li><?= icon('phone', 18) ?><a href="tel:<?= e((string) preg_replace('/[^0-9+]/', '', strtr($phone, ['۰' => '0', '۱' => '1', '۲' => '2', '۳' => '3', '۴' => '4', '۵' => '5', '۶' => '6', '۷' => '7', '۸' => '8', '۹' => '9']))) ?>" dir="ltr"><?= e($phone) ?></a></li>
                        <?php endif; ?>
                        <?php if ($tg !== '') : ?>
                            <li><?= icon('telegram', 18) ?><a href="<?= e_url($tg) ?>" target="_blank" rel="noopener">پشتیبانی در تلگرام</a></li>
                        <?php endif; ?>
                        <?php if ($hours !== '') : ?>
                            <li><?= icon('clock', 18) ?><span><?= e($hours) ?></span></li>
                        <?php endif; ?>
                        <?php if ($address !== '') : ?>
                            <li><?= icon('map-pin', 18) ?><span><?= e($address) ?></span></li>
                        <?php endif; ?>
                    </ul>
                </div>
            <?php endif; ?>

            <?php if ($trust) : ?>
                <div class="pt-footer__col pt-footer__trust">
                    <h2 class="pt-footer__title">نمادهای اعتماد</h2>
                    <div class="pt-footer__badges">
                        <?php if ($enamad !== '') : ?>
                            <div class="pt-badge-box pt-badge-box--enamad"><?= $enamad ?></div>
                        <?php endif; ?>
                        <?php if ($badges !== '') : ?>
                            <div class="pt-badge-box pt-badge-box--extra"><?= $badges ?></div>
                        <?php endif; ?>
                    </div>
                </div>
            <?php endif; ?>
        </div>

        <div class="pt-footer__bottom">
            <p class="pt-footer__copy"><?= e(pt_copyright()) ?></p>
            <?php if ($pages) : ?>
                <nav class="pt-footer__nav" aria-label="صفحات">
                    <ul class="pt-footer__menu">
                        <?php foreach ($pages as $p) : ?>
                            <li><a href="<?= e(url(rawurlencode((string) $p['slug']))) ?>"><?= e($p['title']) ?></a></li>
                        <?php endforeach; ?>
                    </ul>
                </nav>
            <?php endif; ?>
            <?php if (opt_on('show_credit')) : ?>
                <p class="pt-footer__credit">
                    طراحی و توسعه:
                    <a href="https://soradigital.ir" target="_blank" rel="noopener">Sora Digital</a>
                </p>
            <?php endif; ?>
        </div>
    </div>
</footer>

<?php if (opt_on('mobile_sticky_cta')) : ?>
    <div class="pt-sticky-cta" data-sticky-cta inert>
        <div class="pt-sticky-cta__text">
            <strong><?= e((string) opt('download_label')) ?></strong>
            <span><?= e((string) opt('hero_note_trial')) ?></span>
        </div>
        <?php download_button('sm'); ?>
    </div>
<?php endif; ?>

<button class="pt-to-top" type="button" data-to-top aria-label="بازگشت به بالا">
    <?= icon('chevron-down', 20) ?>
</button>
