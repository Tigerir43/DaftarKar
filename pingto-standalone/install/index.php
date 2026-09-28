<?php
/**
 * Pingto installation wizard.
 *
 * 1. Checks PHP version, extensions and writable folders
 * 2. Asks for database + site + first admin details
 * 3. Creates tables, seeds default content, writes config/config.php
 * 4. Locks itself (storage/install.lock + install/.htaccess)
 */

declare(strict_types=1);

use App\Core\Auth;
use App\Core\Csrf;
use App\Core\DB;
use App\Core\Response;
use App\Core\Session;
use App\Core\Settings;

require dirname(__DIR__) . '/app/bootstrap.php';

// Locked after a successful installation.
if (is_file(PT_LOCK)) {
    http_response_code(404);
    header('Content-Type: text/html; charset=utf-8');
    exit('<!doctype html><meta charset="utf-8"><title>404</title><p style="font-family:Tahoma;text-align:center;margin-top:20vh">نصب‌کننده قفل شده است.</p>');
}

Response::securityHeaders(true);
Response::csp(true);
Session::start('PT_INSTALL');

/* ------------------------------------------------------------------ checks */

function pt_install_checks(): array
{
    $ext = static fn (string $e) => extension_loaded($e);
    $w = static function (string $rel): bool {
        $p = PT_ROOT . '/' . $rel;
        return is_dir($p) && is_writable($p);
    };
    return [
        // [label, ok, required]
        ['PHP نسخه ۸٫۲ یا بالاتر (فعلی: ' . PHP_VERSION . ')', PHP_VERSION_ID >= 80200, true],
        ['افزونه PDO', $ext('pdo'), true],
        ['افزونه PDO MySQL', $ext('pdo_mysql'), true],
        ['افزونه mbstring', $ext('mbstring'), true],
        ['افزونه JSON', function_exists('json_encode'), true],
        ['افزونه fileinfo (تشخیص نوع فایل)', $ext('fileinfo'), true],
        ['افزونه DOM (پاک‌سازی HTML)', $ext('dom'), true],
        ['افزونه GD (پردازش و WebP تصاویر)', $ext('gd'), false],
        ['افزونه zlib (فشرده‌سازی پشتیبان)', $ext('zlib'), false],
        ['افزونه Zip (پشتیبان تصاویر)', class_exists(ZipArchive::class), false],
        ['پوشه config قابل نوشتن', $w('config'), true],
        ['پوشه storage قابل نوشتن', $w('storage') && $w('storage/cache') && $w('storage/cache/pages') && $w('storage/logs') && $w('storage/backups') && $w('storage/sessions'), true],
        ['پوشه public/uploads قابل نوشتن', $w('public/uploads'), true],
    ];
}

$checks = pt_install_checks();
$ready = !in_array(false, array_map(static fn ($c) => !$c[2] || $c[1], $checks), true);

$step = $ready && (($_GET['step'] ?? '') === 'setup' || ($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'POST') ? 'setup' : 'check';
$errors = [];
$old = [
    'site_url'  => pt_site_url(),
    'site_name' => 'پینگتو',
    'db_host'   => 'localhost',
    'db_port'   => '3306',
    'db_name'   => '',
    'db_user'   => '',
    'db_prefix' => 'pt_',
    'username'  => '',
    'email'     => '',
];
$done = false;

/* ------------------------------------------------------------------ install */

if ($step === 'setup' && ($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'POST') {
    if (!Csrf::check()) {
        $errors[] = 'نشست منقضی شده است؛ صفحه را بازخوانی کنید.';
    }
    foreach (array_keys($old) as $k) {
        $old[$k] = trim((string) (is_string($_POST[$k] ?? null) ? $_POST[$k] : ''));
    }
    $dbPass = is_string($_POST['db_pass'] ?? null) ? $_POST['db_pass'] : '';
    $password = is_string($_POST['password'] ?? null) ? $_POST['password'] : '';
    $password2 = is_string($_POST['password2'] ?? null) ? $_POST['password2'] : '';

    $old['site_url'] = rtrim($old['site_url'], '/');
    if (!preg_match('#^https?://[^\s/$.?\#].[^\s]*$#i', $old['site_url']) || !filter_var(preg_replace('/[^\x20-\x7E]/', 'a', $old['site_url']), FILTER_VALIDATE_URL)) {
        $errors[] = 'آدرس سایت معتبر نیست (مثال: https://pingto.ir).';
    }
    $old['site_name'] = mb_substr(strip_tags($old['site_name']), 0, 60) ?: 'پینگتو';
    if (!preg_match('/^[A-Za-z0-9.\-_:\[\]]{1,190}$/', $old['db_host'])) {
        $errors[] = 'میزبان پایگاه داده معتبر نیست.';
    }
    if (!ctype_digit($old['db_port']) || (int) $old['db_port'] < 1 || (int) $old['db_port'] > 65535) {
        $errors[] = 'پورت پایگاه داده معتبر نیست.';
    }
    if (!preg_match('/^[A-Za-z0-9_$\-]{1,64}$/', $old['db_name'])) {
        $errors[] = 'نام پایگاه داده معتبر نیست.';
    }
    if (!preg_match('/^[A-Za-z0-9_.$\-@]{1,80}$/', $old['db_user'])) {
        $errors[] = 'نام کاربری پایگاه داده معتبر نیست.';
    }
    if (!preg_match('/^[a-z0-9_]{0,12}$/', $old['db_prefix'])) {
        $errors[] = 'پیشوند جداول فقط می‌تواند شامل حروف کوچک انگلیسی، عدد و _ باشد (حداکثر ۱۲).';
    }
    if (!preg_match('/^[A-Za-z0-9_.\-]{3,40}$/', $old['username'])) {
        $errors[] = 'نام کاربری مدیر باید ۳ تا ۴۰ کاراکتر (حروف انگلیسی، عدد، . - _) باشد.';
    }
    if ($old['email'] !== '' && !filter_var($old['email'], FILTER_VALIDATE_EMAIL)) {
        $errors[] = 'ایمیل مدیر معتبر نیست.';
    }
    if ($password !== $password2) {
        $errors[] = 'تکرار رمز عبور مطابقت ندارد.';
    } elseif ($problem = Auth::passwordProblem($password, $old['username'])) {
        $errors[] = $problem;
    }

    $pdo = null;
    if (!$errors) {
        try {
            $pdo = DB::connect(['host' => $old['db_host'], 'port' => (int) $old['db_port'], 'name' => $old['db_name'], 'user' => $old['db_user'], 'pass' => $dbPass]);
        } catch (PDOException $e) {
            error_log('[Pingto installer] DB connect: ' . $e->getMessage());
            $errors[] = 'اتصال به پایگاه داده برقرار نشد. نام پایگاه داده، نام کاربری، رمز عبور و دسترسی کاربر به پایگاه داده را در cPanel بررسی کنید.';
        }
    }

    if (!$errors && $pdo) {
        $prefix = $old['db_prefix'];
        try {
            $exists = $pdo->prepare('SELECT COUNT(*) FROM information_schema.TABLES WHERE table_schema = DATABASE() AND table_name = ?');
            $exists->execute([$prefix . 'admins']);
            if ((int) $exists->fetchColumn() > 0 && (int) $pdo->query('SELECT COUNT(*) FROM `' . $prefix . 'admins`')->fetchColumn() > 0) {
                $errors[] = 'این پایگاه داده قبلاً شامل نصب پینگتو با همین پیشوند است. پیشوند دیگری انتخاب کنید یا جداول قبلی را حذف کنید.';
            }
        } catch (Throwable $e) {
            error_log('[Pingto installer] check: ' . $e->getMessage());
        }
    }

    if (!$errors && $pdo) {
        try {
            // 1) Tables.
            $sql = str_replace('{{p}}', $old['db_prefix'], (string) file_get_contents(PT_ROOT . '/database/schema.sql'));
            $sql = (string) preg_replace('/^\s*--.*$/m', '', $sql);
            foreach (array_filter(array_map('trim', explode(';', $sql))) as $statement) {
                $pdo->exec($statement);
            }

            // 2) Config (in memory first so the app classes can use the DB).
            $config = [
                'db'  => ['host' => $old['db_host'], 'port' => (int) $old['db_port'], 'name' => $old['db_name'], 'user' => $old['db_user'], 'pass' => $dbPass, 'prefix' => $old['db_prefix']],
                'app' => ['url' => $old['site_url'], 'key' => bin2hex(random_bytes(32)), 'debug' => false, 'timezone' => 'Asia/Tehran'],
            ];
            $GLOBALS['pt_config'] = $config;
            DB::usePdo($pdo, $old['db_prefix']);

            // 3) Admin + default content.
            $now = date('Y-m-d H:i:s');
            DB::insert('admins', [
                'username' => $old['username'], 'email' => $old['email'], 'display_name' => $old['username'],
                'password_hash' => password_hash($password, PASSWORD_DEFAULT), 'is_active' => 1, 'created_at' => $now,
            ]);
            if ((int) DB::value('SELECT COUNT(*) FROM ' . DB::t('faq')) === 0) {
                (require PT_ROOT . '/database/seed.php')();
            }
            Settings::save([
                // Only the initial value: everything else derives from site_name,
                // and the admin panel can always change it later.
                'site_name'    => $old['site_name'],
                'data_version' => Settings::DATA_VERSION,
                'hsts'         => '0',
            ]);

            // 4) Write config + lock.
            $php = "<?php\n// Generated by the Pingto installer on " . date('Y-m-d H:i') . ". Keep this file private.\n\nreturn " . var_export($config, true) . ";\n";
            if (file_put_contents(PT_ROOT . '/config/config.php', $php, LOCK_EX) === false) {
                throw new RuntimeException('نوشتن فایل config/config.php ممکن نشد.');
            }
            @chmod(PT_ROOT . '/config/config.php', 0640);
            if (file_put_contents(PT_LOCK, 'Installed ' . date('c') . "\n", LOCK_EX) === false) {
                @unlink(PT_ROOT . '/config/config.php');
                throw new RuntimeException('ساخت فایل قفل storage/install.lock ممکن نشد؛ دسترسی پوشه storage را بررسی کنید.');
            }
            @file_put_contents(__DIR__ . '/.htaccess', "# Installer locked after installation.\n<IfModule mod_authz_core.c>\n    Require all denied\n</IfModule>\n<IfModule !mod_authz_core.c>\n    Order allow,deny\n    Deny from all\n</IfModule>\n");

            DB::insert('logs', ['level' => 'notice', 'event' => 'installed', 'message' => 'Pingto ' . PT_VERSION, 'ip' => (string) ($_SERVER['REMOTE_ADDR'] ?? ''), 'user_agent' => mb_substr((string) ($_SERVER['HTTP_USER_AGENT'] ?? ''), 0, 255), 'created_at' => $now]);
            Session::destroy();
            $done = true;
        } catch (Throwable $e) {
            error_log('[Pingto installer] ' . $e->getMessage());
            $errors[] = 'نصب با خطا متوقف شد: ' . $e->getMessage();
        }
    }
}

$base = rtrim(pt_base_path(), '/');
$checkUrl = $base . '/install/';
$setupUrl = $base . '/install/?step=setup';
?>
<!doctype html>
<html lang="fa-IR" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>نصب پینگتو</title>
<link rel="icon" href="<?= e(url('assets/images/favicon.svg')) ?>" type="image/svg+xml">
<?php /* Versioned URL: assets are cached as "immutable", which Firefox honours even on reload. */ ?>
<link rel="stylesheet" href="<?= e(asset('css/admin.css')) ?>">
</head>
<body class="pa pa-auth<?= $step === 'check' && $ready ? ' pa-has-bar' : '' ?>">
<main class="pa-auth__box pa-auth__box--wide">
    <div class="pa-auth__brand"><?= logo_mark(52) ?><h1>نصب وب‌سایت پینگتو</h1><p>نسخه مستقل (بدون وردپرس) — Sora Digital</p></div>

    <ol class="pa-steps">
        <li class="<?= $step === 'check' ? 'is-active' : 'is-done' ?>">۱ <span>بررسی سرور</span></li>
        <li class="<?= $done ? 'is-done' : ($step === 'setup' ? 'is-active' : '') ?>">۲ <span>پایگاه داده و مدیر</span></li>
        <li class="<?= $done ? 'is-active' : '' ?>">۳ <span>پایان</span></li>
    </ol>

    <?php foreach ($errors as $err) : ?>
        <div class="pa-alert pa-alert--error" role="alert"><?= e($err) ?></div>
    <?php endforeach; ?>

    <?php if ($done) : ?>
        <div class="pa-alert pa-alert--success">نصب با موفقیت انجام شد و نصب‌کننده قفل شد.</div>
        <ul class="pa-list pa-list--check">
            <li>جداول پایگاه داده ساخته و محتوای پیش‌فرض وارد شد.</li>
            <li>فایل تنظیمات <code>config/config.php</code> ایجاد شد.</li>
            <li>فایل <code>storage/install.lock</code> ساخته شد و مسیر <code>/install</code> غیرقابل دسترس است.</li>
            <li>برای امنیت بیشتر می‌توانید پوشه <code>install</code> را از هاست حذف کنید.</li>
        </ul>
        <div class="pa-actions" style="padding:0">
            <a class="pa-btn pa-btn--primary" href="<?= e($base . '/admin/login') ?>">ورود به پنل مدیریت</a>
            <a class="pa-btn pa-btn--ghost" href="<?= e($base . '/') ?>">مشاهده سایت</a>
        </div>
    <?php elseif ($step === 'check') : ?>
        <?php
        $failedRequired = array_filter($checks, static fn ($c) => $c[2] && !$c[1]);
        $failedOptional = array_filter($checks, static fn ($c) => !$c[2] && !$c[1]);
        ?>
        <?php /* Result + action first, so the Continue button is visible without scrolling. */ ?>
        <?php if ($ready) : ?>
            <div class="pa-alert pa-alert--success pa-install-result" role="status">
                <strong>✓ سرور شما همه پیش‌نیازهای الزامی را دارد.</strong>
                <?php if ($failedOptional) : ?>
                    <span><?= e(fa_num(count($failedOptional))) ?> مورد اختیاری در دسترس نیست؛ نصب بدون مشکل انجام می‌شود.</span>
                <?php endif; ?>
            </div>
            <a class="pa-btn pa-btn--primary pa-btn--block pa-btn--lg" id="pt-install-continue" href="<?= e($setupUrl) ?>">ادامه نصب ←</a>
        <?php else : ?>
            <div class="pa-alert pa-alert--error" role="alert">
                <strong>✕ <?= e(fa_num(count($failedRequired))) ?> پیش‌نیاز الزامی برقرار نیست.</strong>
                <span>موارد قرمز زیر را برطرف کنید (نسخه PHP را از «Select PHP Version» در cPanel تغییر دهید و دسترسی پوشه‌ها را ۷۵۵ قرار دهید)، سپس صفحه را بازخوانی کنید.</span>
            </div>
            <a class="pa-btn pa-btn--ghost pa-btn--block" href="<?= e($checkUrl) ?>">بررسی مجدد</a>
        <?php endif; ?>

        <details class="pa-check-details"<?= $ready && !$failedOptional ? '' : ' open' ?>>
            <summary>جزئیات بررسی سرور (<?= e(fa_num(count($checks) - count($failedRequired) - count($failedOptional))) ?> از <?= e(fa_num(count($checks))) ?> مورد)</summary>
            <table class="pa-checks">
                <?php foreach ($checks as [$label, $ok, $required]) : ?>
                    <tr>
                        <td class="pa-checks__icon"><?= $ok ? '<span class="ok" aria-label="موفق">✓</span>' : ($required ? '<span class="bad" aria-label="ناموفق">✕</span>' : '<span class="opt" aria-label="اختیاری">!</span>') ?></td>
                        <td><?= e($label) ?><?= $required ? '' : ' <span class="pa-muted pa-small">(اختیاری)</span>' ?></td>
                    </tr>
                <?php endforeach; ?>
            </table>
        </details>

        <?php if ($ready) : ?>
            <?php /* Always-visible action bar (desktop + mobile). */ ?>
            <div class="pa-install-bar">
                <span>همه پیش‌نیازها برقرار است</span>
                <a class="pa-btn pa-btn--primary" href="<?= e($setupUrl) ?>">ادامه نصب ←</a>
            </div>
        <?php endif; ?>
    <?php else : ?>
        <form method="post" action="<?= e($setupUrl) ?>" class="pa-form" autocomplete="off">
            <?= Csrf::field() ?>
            <fieldset class="pa-fieldset">
                <legend>اطلاعات سایت</legend>
                <div class="pa-cols">
                    <div class="pa-field"><label class="pa-label" for="site_url">آدرس سایت</label><input type="text" id="site_url" name="site_url" value="<?= e($old['site_url']) ?>" required dir="ltr"><p class="pa-desc">بدون / انتهایی. مثال: https://pingto.ir</p></div>
                    <div class="pa-field"><label class="pa-label" for="site_name">نام سایت</label><input type="text" id="site_name" name="site_name" value="<?= e($old['site_name']) ?>" required maxlength="60"></div>
                </div>
            </fieldset>
            <fieldset class="pa-fieldset">
                <legend>پایگاه داده MySQL</legend>
                <p class="pa-desc">ابتدا در cPanel از بخش «MySQL® Databases» یک پایگاه داده و کاربر بسازید و کاربر را با دسترسی ALL PRIVILEGES به پایگاه داده اضافه کنید.</p>
                <div class="pa-cols">
                    <div class="pa-field"><label class="pa-label" for="db_name">نام پایگاه داده</label><input type="text" id="db_name" name="db_name" value="<?= e($old['db_name']) ?>" required dir="ltr" placeholder="cpaneluser_pingto"></div>
                    <div class="pa-field"><label class="pa-label" for="db_user">نام کاربری پایگاه داده</label><input type="text" id="db_user" name="db_user" value="<?= e($old['db_user']) ?>" required dir="ltr"></div>
                    <div class="pa-field"><label class="pa-label" for="db_pass">رمز عبور پایگاه داده</label><input type="password" id="db_pass" name="db_pass" dir="ltr" autocomplete="new-password"></div>
                    <div class="pa-field"><label class="pa-label" for="db_host">میزبان (Host)</label><input type="text" id="db_host" name="db_host" value="<?= e($old['db_host']) ?>" required dir="ltr"></div>
                    <div class="pa-field"><label class="pa-label" for="db_port">پورت</label><input type="text" id="db_port" name="db_port" value="<?= e($old['db_port']) ?>" required dir="ltr" inputmode="numeric"></div>
                    <div class="pa-field"><label class="pa-label" for="db_prefix">پیشوند جداول</label><input type="text" id="db_prefix" name="db_prefix" value="<?= e($old['db_prefix']) ?>" dir="ltr" maxlength="12"></div>
                </div>
            </fieldset>
            <fieldset class="pa-fieldset">
                <legend>حساب مدیر اصلی</legend>
                <div class="pa-cols">
                    <div class="pa-field"><label class="pa-label" for="username">نام کاربری</label><input type="text" id="username" name="username" value="<?= e($old['username']) ?>" required dir="ltr" pattern="[A-Za-z0-9_.\-]{3,40}" autocomplete="username"></div>
                    <div class="pa-field"><label class="pa-label" for="email">ایمیل (اختیاری)</label><input type="email" id="email" name="email" value="<?= e($old['email']) ?>" dir="ltr"></div>
                    <div class="pa-field"><label class="pa-label" for="password">رمز عبور</label><input type="password" id="password" name="password" required minlength="<?= Auth::MIN_PASSWORD ?>" dir="ltr" autocomplete="new-password"><p class="pa-desc">حداقل <?= e(fa_num(Auth::MIN_PASSWORD)) ?> کاراکتر، ترکیب حروف و اعداد.</p></div>
                    <div class="pa-field"><label class="pa-label" for="password2">تکرار رمز عبور</label><input type="password" id="password2" name="password2" required dir="ltr" autocomplete="new-password"></div>
                </div>
            </fieldset>
            <button type="submit" class="pa-btn pa-btn--primary pa-btn--block">نصب پینگتو</button>
        </form>
    <?php endif; ?>
</main>
</body>
</html>
