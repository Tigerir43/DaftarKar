<?php
/**
 * FAQ accordion (items from the FAQ manager). Answers are sanitized rich
 * text (sanitized on save and again on output).
 *
 * @var array $faqs
 */

use App\Core\Sanitizer;

if (!$faqs) {
    return;
}
$contactUrl = (string) opt('contact_url');
$showContact = $contactUrl !== '' && opt('contact_label') && ($contactUrl !== '#contact' || pt_has_contact());
?>
<section class="pt-section pt-faq" id="faq">
    <div class="pt-container pt-faq__grid">
        <div class="pt-faq__aside">
            <?php section_head((string) opt('faq_eyebrow'), (string) opt('faq_title'), (string) opt('faq_text'), 'start'); ?>

            <?php if ($showContact) : ?>
                <div class="pt-faq__contact pt-card"<?= reveal(2) ?>>
                    <span class="pt-faq__contact-icon" aria-hidden="true"><?= icon('headset', 26) ?></span>
                    <h3><?= e((string) opt('faq_contact_title')) ?></h3>
                    <p><?= e((string) opt('faq_contact_text')) ?></p>
                    <a class="pt-btn pt-btn--ghost pt-btn--sm" href="<?= e_url(pt_link($contactUrl)) ?>">
                        <?= icon('message', 18) ?>
                        <span><?= e((string) opt('contact_label')) ?></span>
                    </a>
                </div>
            <?php endif; ?>
        </div>

        <div class="pt-accordion" data-accordion>
            <?php foreach (array_values($faqs) as $i => $faq) : ?>
                <?php $open = $i === 0; ?>
                <div class="pt-accordion__item<?= $open ? ' is-open' : '' ?>"<?= reveal(min($i + 1, 6)) ?>>
                    <h3 class="pt-accordion__heading">
                        <button type="button" class="pt-accordion__btn" id="pt-faq-q<?= $i ?>" aria-expanded="<?= $open ? 'true' : 'false' ?>" aria-controls="pt-faq-a<?= $i ?>">
                            <span><?= e($faq['question']) ?></span>
                            <span class="pt-accordion__icon" aria-hidden="true"></span>
                        </button>
                    </h3>
                    <div class="pt-accordion__panel" id="pt-faq-a<?= $i ?>" role="region" aria-labelledby="pt-faq-q<?= $i ?>">
                        <div class="pt-accordion__inner"><?= Sanitizer::richText((string) $faq['answer']) ?></div>
                    </div>
                </div>
            <?php endforeach; ?>
        </div>
    </div>
</section>
