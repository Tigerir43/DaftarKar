<?php
/**
 * @var string $title
 * @var string $message
 */
?>
<div class="ad-card ad-message">
    <h1><?= e($title) ?></h1>
    <p><?= e($message) ?></p>
    <a class="ad-btn ad-btn--primary" href="<?= e(admin_url()) ?>">بازگشت به داشبورد</a>
</div>
