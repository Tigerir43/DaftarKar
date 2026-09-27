<?php
/**
 * @var string $title
 * @var string $message
 */
?>
<div class="pa-card pa-message">
    <h1><?= e($title) ?></h1>
    <p><?= e($message) ?></p>
    <a class="pa-btn pa-btn--primary" href="<?= e(admin_url()) ?>">بازگشت به داشبورد</a>
</div>
