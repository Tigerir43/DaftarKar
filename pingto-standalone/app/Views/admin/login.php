<?php
/**
 * Admin login.
 *
 * @var string $error
 * @var string $username
 */

use App\Core\Csrf;
use App\Core\Session;

$flash = Session::takeFlash();
?>
<!doctype html>
<html lang="fa-IR" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>ورود به پنل مدیریت پینگتو</title>
<link rel="icon" href="<?= e(url('assets/images/favicon.svg')) ?>" type="image/svg+xml">
<link rel="stylesheet" href="<?= e(asset('css/admin.css')) ?>">
</head>
<body class="ad ad-auth">
<main class="ad-auth__box">
    <div class="ad-auth__brand"><?= logo_mark(52) ?><h1>ورود به پنل مدیریت</h1><p>پینگتو — اتصال پایدارتر، تجربه بهتر در بازی</p></div>
    <?php foreach ($flash as [$type, $msg]) : ?>
        <div class="ad-alert ad-alert--<?= e($type) ?>"><?= e($msg) ?></div>
    <?php endforeach; ?>
    <?php if ($error !== '') : ?>
        <div class="ad-alert ad-alert--error" role="alert"><?= e($error) ?></div>
    <?php endif; ?>
    <form method="post" action="<?= e(admin_url('login')) ?>" class="ad-form" autocomplete="on">
        <?= Csrf::field() ?>
        <div class="ad-field">
            <label class="ad-label" for="username">نام کاربری</label>
            <input type="text" id="username" name="username" value="<?= e($username) ?>" required autocomplete="username" dir="ltr" maxlength="60" autofocus>
        </div>
        <div class="ad-field">
            <label class="ad-label" for="password">رمز عبور</label>
            <input type="password" id="password" name="password" required autocomplete="current-password" dir="ltr" maxlength="200">
        </div>
        <button type="submit" class="ad-btn ad-btn--primary ad-btn--block">ورود</button>
    </form>
    <p class="ad-auth__foot"><a href="<?= e(url('/')) ?>">بازگشت به سایت</a></p>
</main>
</body>
</html>
