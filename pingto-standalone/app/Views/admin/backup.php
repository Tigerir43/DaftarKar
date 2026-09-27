<?php
/**
 * @var array $files
 * @var bool  $zip
 * @var bool  $gz
 */

use App\Controllers\Admin\Panel;
use App\Core\Csrf;
?>
<div class="ad-head"><h1>پشتیبان‌گیری</h1></div>

<div class="ad-grid-2">
    <div class="ad-card">
        <h2 class="ad-card__title"><?= icon('database', 18) ?>پشتیبان پایگاه داده</h2>
        <p class="ad-muted">خروجی کامل SQL از همه جداول<?= $gz ? ' (فشرده gzip)' : '' ?>. برای بازگردانی، فایل را در phpMyAdmin هاست Import کنید.</p>
        <form method="post" action="<?= e(admin_url('backup/create')) ?>">
            <?= Csrf::field() ?><input type="hidden" name="type" value="db">
            <button class="ad-btn ad-btn--primary" type="submit">ساخت پشتیبان پایگاه داده</button>
        </form>
    </div>
    <div class="ad-card">
        <h2 class="ad-card__title"><?= icon('file', 18) ?>پشتیبان تصاویر</h2>
        <p class="ad-muted">فایل ZIP از پوشه public/uploads.</p>
        <form method="post" action="<?= e(admin_url('backup/create')) ?>">
            <?= Csrf::field() ?><input type="hidden" name="type" value="uploads">
            <button class="ad-btn ad-btn--ghost" type="submit"<?= $zip ? '' : ' disabled' ?>>ساخت ZIP تصاویر</button>
        </form>
        <?php if (!$zip) : ?><p class="ad-desc">افزونه ZipArchive روی هاست فعال نیست.</p><?php endif; ?>
    </div>
</div>

<div class="ad-card ad-card--flush">
    <div class="ad-table-wrap">
        <table class="ad-table">
            <thead><tr><th>فایل</th><th>حجم</th><th>تاریخ</th><th class="ad-col-actions">عملیات</th></tr></thead>
            <tbody>
            <?php foreach ($files as $f) : ?>
                <tr>
                    <td dir="ltr"><code><?= e($f['name']) ?></code></td>
                    <td><?= e(Panel::bytes($f['size'])) ?></td>
                    <td dir="ltr"><?= e(date('Y-m-d H:i', $f['time'])) ?></td>
                    <td class="ad-col-actions">
                        <a class="ad-icon-btn" href="<?= e(admin_url('backup/download') . '?f=' . rawurlencode($f['name'])) ?>" title="دانلود" aria-label="دانلود"><?= icon('download', 16) ?></a>
                        <form method="post" action="<?= e(admin_url('backup/delete')) ?>" class="ad-inline" data-confirm="این فایل پشتیبان حذف شود؟">
                            <?= Csrf::field() ?><input type="hidden" name="f" value="<?= e($f['name']) ?>">
                            <button class="ad-icon-btn ad-icon-btn--danger" type="submit" title="حذف" aria-label="حذف"><?= icon('trash', 16) ?></button>
                        </form>
                    </td>
                </tr>
            <?php endforeach; ?>
            <?php if (!$files) : ?><tr><td colspan="4" class="ad-muted ad-empty">هنوز نسخه پشتیبانی ساخته نشده است.</td></tr><?php endif; ?>
            </tbody>
        </table>
    </div>
    <p class="ad-desc ad-pad">فقط ۱۰ فایل آخر نگهداری می‌شوند تا فضای هاست پر نشود. فایل‌ها در پوشه خصوصی storage/backups ذخیره شده و فقط از همین پنل قابل دانلود هستند.</p>
</div>
