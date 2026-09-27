<?php
/**
 * Security settings, password change, admin accounts.
 *
 * @var array $fields
 * @var array $values
 * @var array $admins
 * @var ?array $admin
 */

use App\Core\Auth;
use App\Core\Csrf;
use App\Core\Form;
?>
<div class="ad-head">
    <h1>تنظیمات امنیتی</h1>
    <a class="ad-btn ad-btn--ghost ad-btn--sm" href="<?= e(admin_url('logs?event=login_failed')) ?>">ورودهای ناموفق</a>
</div>

<div class="ad-grid-2">
    <form method="post" action="<?= e(admin_url('security/password')) ?>" class="ad-card ad-form" autocomplete="off">
        <h2 class="ad-card__title"><?= icon('lock', 18) ?>تغییر رمز عبور</h2>
        <?= Csrf::field() ?>
        <div class="ad-field"><label class="ad-label" for="cp">رمز عبور فعلی</label><input type="password" id="cp" name="current_password" required autocomplete="current-password" dir="ltr"></div>
        <div class="ad-field"><label class="ad-label" for="np">رمز عبور جدید</label><input type="password" id="np" name="new_password" required minlength="<?= Auth::MIN_PASSWORD ?>" autocomplete="new-password" dir="ltr"><p class="ad-desc">حداقل <?= e(fa_num(Auth::MIN_PASSWORD)) ?> کاراکتر، ترکیب حروف و اعداد.</p></div>
        <div class="ad-field"><label class="ad-label" for="np2">تکرار رمز عبور جدید</label><input type="password" id="np2" name="confirm_password" required autocomplete="new-password" dir="ltr"></div>
        <button type="submit" class="ad-btn ad-btn--primary">تغییر رمز عبور</button>
    </form>

    <div class="ad-card">
        <h2 class="ad-card__title"><?= icon('user', 18) ?>مدیران</h2>
        <div class="ad-table-wrap">
            <table class="ad-table">
                <thead><tr><th>نام کاربری</th><th>آخرین ورود</th><th>وضعیت</th><th></th></tr></thead>
                <tbody>
                <?php foreach ($admins as $a) : ?>
                    <tr>
                        <td dir="ltr"><?= e($a['username']) ?></td>
                        <td dir="ltr" class="ad-small"><?= e((string) ($a['last_login_at'] ?? '—')) ?><br><span class="ad-muted"><?= e($a['last_login_ip']) ?></span></td>
                        <td><?= (int) $a['is_active'] === 1 ? '<span class="ad-badge ad-badge--ok">فعال</span>' : '<span class="ad-badge">غیرفعال</span>' ?></td>
                        <td class="ad-col-actions">
                            <?php if ((int) $a['id'] !== (int) ($admin['id'] ?? 0)) : ?>
                                <form method="post" action="<?= e(admin_url('security/admins/' . (int) $a['id'] . '/toggle')) ?>" class="ad-inline"><?= Csrf::field() ?><button class="ad-icon-btn" type="submit" title="فعال/غیرفعال"><?= icon('refresh', 16) ?></button></form>
                                <form method="post" action="<?= e(admin_url('security/admins/' . (int) $a['id'] . '/delete')) ?>" class="ad-inline" data-confirm="این مدیر حذف شود؟"><?= Csrf::field() ?><button class="ad-icon-btn ad-icon-btn--danger" type="submit" title="حذف"><?= icon('trash', 16) ?></button></form>
                            <?php else : ?>
                                <span class="ad-muted ad-small">شما</span>
                            <?php endif; ?>
                        </td>
                    </tr>
                <?php endforeach; ?>
                </tbody>
            </table>
        </div>
        <details class="ad-details">
            <summary>افزودن مدیر جدید</summary>
            <form method="post" action="<?= e(admin_url('security/admins')) ?>" class="ad-form" autocomplete="off">
                <?= Csrf::field() ?>
                <div class="ad-field"><label class="ad-label" for="nu">نام کاربری</label><input type="text" id="nu" name="username" required pattern="[A-Za-z0-9_.\-]{3,40}" dir="ltr"></div>
                <div class="ad-field"><label class="ad-label" for="ne">ایمیل (اختیاری)</label><input type="email" id="ne" name="email" dir="ltr"></div>
                <div class="ad-field"><label class="ad-label" for="npw">رمز عبور</label><input type="password" id="npw" name="password" required minlength="<?= Auth::MIN_PASSWORD ?>" autocomplete="new-password" dir="ltr"></div>
                <button type="submit" class="ad-btn ad-btn--ghost">افزودن مدیر</button>
            </form>
        </details>
    </div>
</div>

<form method="post" action="<?= e(admin_url('security')) ?>" class="ad-card ad-form" data-dirty-guard>
    <?= Csrf::field() ?>
    <?php foreach ($fields as $key => $f) : ?>
        <?= Form::field($key, $f, $values[$key] ?? ($f['default'] ?? '')) ?>
    <?php endforeach; ?>
    <div class="ad-actions ad-actions--sticky"><button type="submit" class="ad-btn ad-btn--primary">ذخیره تنظیمات امنیتی</button></div>
</form>

<div class="ad-card">
    <h2 class="ad-card__title"><?= icon('shield', 18) ?>محافظت‌های فعال</h2>
    <ul class="ad-list ad-list--check">
        <li>رمزهای عبور با password_hash() (bcrypt/argon) ذخیره می‌شوند.</li>
        <li>توکن CSRF در همه فرم‌ها و بررسی هدر Origin.</li>
        <li>بازسازی شناسه نشست پس از ورود، کوکی HttpOnly + SameSite=Strict<?= pt_is_https() ? ' + Secure' : '' ?>.</li>
        <li>محدودیت تلاش ورود بر اساس IP و نام کاربری.</li>
        <li>همه کوئری‌ها با PDO Prepared Statements.</li>
        <li>بررسی MIME، ساختار و بازسازی تصاویر آپلودی؛ اجرای PHP در پوشه آپلود غیرفعال است.</li>
        <li>هدرهای امنیتی (CSP، X-Frame-Options، nosniff، Referrer-Policy، Permissions-Policy).</li>
        <li>پوشه‌های app، config، database و storage از طریق وب قابل دسترسی نیستند.</li>
    </ul>
    <form method="post" action="<?= e(admin_url('cache/clear')) ?>" class="ad-inline">
        <?= Csrf::field() ?><input type="hidden" name="back" value="security">
        <button class="ad-btn ad-btn--ghost ad-btn--sm" type="submit"><?= icon('refresh', 16) ?>پاک‌سازی کش</button>
    </form>
</div>
