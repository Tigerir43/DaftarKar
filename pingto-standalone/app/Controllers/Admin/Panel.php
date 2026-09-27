<?php

declare(strict_types=1);

namespace App\Controllers\Admin;

use App\Core\Auth;
use App\Core\Cache;
use App\Core\Csrf;
use App\Core\DB;
use App\Core\Logger;
use App\Core\Response;
use App\Core\Sanitizer;
use App\Core\Schema;
use App\Core\Session;
use App\Core\Settings;
use App\Core\Uploader;
use App\Core\View;

/**
 * Admin panel: auth, dashboard, schema-driven settings, security, logs.
 */
final class Panel
{
    /** Admin pages that edit settings groups: slug => [group, title, icon]. */
    public const SETTINGS = [
        'site'     => ['site', 'تنظیمات وب‌سایت', 'sliders'],
        'home'     => ['home', 'ویرایشگر صفحه اصلی', 'layout'],
        'seo'      => ['seo', 'تنظیمات سئو', 'search'],
        'download' => ['downloadpage', 'صفحه دانلود', 'download'],
    ];

    public static function render(string $view, array $data = [], int $status = 200): void
    {
        http_response_code($status);
        header('Content-Type: text/html; charset=utf-8');
        echo View::render('admin/' . $view, $data + ['admin' => Auth::admin(), 'flash' => Session::takeFlash()], 'admin/layout');
    }

    public static function back(string $to, string $type = '', string $msg = ''): never
    {
        if ($msg !== '') {
            Session::flash($type, $msg);
        }
        Response::redirect(admin_url($to));
    }

    /* ------------------------------------------------------------ Auth */

    public static function login(): void
    {
        if (Auth::check()) {
            Response::redirect(admin_url());
        }
        $error = '';
        $username = '';
        if (($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'POST') {
            $username = Sanitizer::text($_POST['username'] ?? '', 60);
            $password = is_string($_POST['password'] ?? null) ? $_POST['password'] : '';
            $result = Auth::attempt($username, $password);
            if ($result === true) {
                Response::redirect(admin_url());
            }
            $error = $result;
        }
        http_response_code($error !== '' ? 401 : 200);
        header('Content-Type: text/html; charset=utf-8');
        echo View::render('admin/login', ['error' => $error, 'username' => $username], null);
    }

    public static function logout(): void
    {
        Logger::log('logout', '', 'info');
        Auth::logout();
        Session::start();
        Session::flash('success', 'با موفقیت خارج شدید.');
        Response::redirect(admin_url('login'));
    }

    /* ------------------------------------------------------------ Dashboard */

    public static function dashboard(): void
    {
        $count = static fn (string $t, string $w = '1=1') => (int) DB::value('SELECT COUNT(*) FROM ' . DB::t($t) . ' WHERE ' . $w);
        $stats = [
            ['سوالات متداول', $count('faq'), 'message', 'faq'],
            ['آموزش‌ها', $count('tutorials', "`status`='published'"), 'book', 'tutorials'],
            ['بازی‌ها', $count('games', '`is_active`=1'), 'gamepad', 'games'],
            ['صفحات', $count('pages'), 'file', 'pages'],
        ];

        $warnings = [];
        if (is_dir(PT_ROOT . '/install') && is_file(PT_ROOT . '/install/index.php')) {
            $warnings[] = 'پوشه install قفل شده است؛ برای امنیت بیشتر می‌توانید آن را از هاست حذف کنید.';
        }
        if (!pt_is_https()) {
            $warnings[] = 'سایت روی HTTPS اجرا نمی‌شود. گواهی SSL رایگان (AutoSSL) را در cPanel فعال کنید.';
        }
        if (pt_config('app.debug')) {
            $warnings[] = 'حالت اشکال‌زدایی (debug) فعال است؛ آن را در config/config.php خاموش کنید.';
        }
        $dl = \App\Models\Content::currentDownload();
        if (!$dl || trim((string) $dl['download_url']) === '') {
            $warnings[] = 'لینک دانلود نسخه فعلی تنظیم نشده است (بخش «نسخه‌ها و دانلود»).';
        }
        if (trim((string) Settings::get('enamad_code', '')) === '') {
            $warnings[] = 'کد نماد اعتماد (اینماد) هنوز وارد نشده است (تنظیمات وب‌سایت › فوتر).';
        }

        $dbSize = 0;
        try {
            $dbSize = (int) DB::value('SELECT SUM(data_length + index_length) FROM information_schema.TABLES WHERE table_schema = DATABASE()');
        } catch (\Throwable) {
        }

        self::render('dashboard', [
            'stats'    => $stats,
            'warnings' => $warnings,
            'release'  => $dl,
            'logs'     => DB::all('SELECT * FROM ' . DB::t('logs') . ' ORDER BY `id` DESC LIMIT 8'),
            'system'   => [
                'نسخه PHP'        => PHP_VERSION,
                'نسخه پینگتو'     => PT_VERSION,
                'پایگاه داده'     => (string) DB::value('SELECT VERSION()'),
                'حجم پایگاه داده' => self::bytes($dbSize),
                'حجم آپلودها'     => self::bytes(self::dirSize(PT_UPLOADS)),
                'حجم کل برنامه'   => self::bytes(self::dirSize(PT_ROOT)),
            ],
        ]);
    }

    /* ------------------------------------------------------------ Settings */

    public static function settings(string $slug): void
    {
        if (!isset(self::SETTINGS[$slug])) {
            self::notFound();
            return;
        }
        [$group, $title] = self::SETTINGS[$slug];
        $tabs = Schema::groups()[$group];
        $tab = input($_GET, 'tab') ?: (string) array_key_first($tabs);
        if (!isset($tabs[$tab])) {
            $tab = (string) array_key_first($tabs);
        }

        if (($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'POST') {
            $errors = self::saveFields($tabs[$tab]['fields']);
            Logger::log('settings_saved', $group . '/' . $tab);
            self::back('settings/' . $slug . '?tab=' . rawurlencode($tab), $errors ? 'error' : 'success', $errors ? implode(' ', $errors) : 'تغییرات با موفقیت ذخیره شد.');
        }

        self::render('settings', [
            'title'  => $title,
            'slug'   => $slug,
            'tabs'   => $tabs,
            'tab'    => $tab,
            'values' => Settings::all(),
            'action' => admin_url('settings/' . $slug . '?tab=' . rawurlencode($tab)),
        ]);
    }

    /**
     * Sanitizes + saves the posted values for a list of schema fields.
     *
     * @return string[] Upload errors (values are still saved).
     */
    public static function saveFields(array $fields): array
    {
        $values = [];
        $errors = [];
        foreach ($fields as $key => $f) {
            if ($f['type'] === 'heading') {
                continue;
            }
            if ($f['type'] === 'image') {
                $current = (string) Settings::get($key, '');
                $new = $current;
                if (!empty($_POST['remove__' . $key])) {
                    Uploader::delete($current);
                    $new = '';
                }
                $file = $_FILES['img__' . $key] ?? null;
                if (is_array($file) && ($file['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_NO_FILE) {
                    try {
                        $new = Uploader::image($file, ['ico' => !empty($f['ico'])]);
                        if ($current !== '' && $current !== $new) {
                            Uploader::delete($current);
                        }
                        Logger::log('upload', $new);
                    } catch (\RuntimeException $e) {
                        $errors[] = $f['label'] . ': ' . $e->getMessage();
                    }
                }
                $values[$key] = $new;
                continue;
            }
            $raw = $_POST[$key] ?? ($f['type'] === 'checkbox' ? '0' : ($f['type'] === 'repeater' ? [] : ''));
            if ($f['type'] === 'repeater' && is_array($raw)) {
                unset($raw['__present']);
            }
            $values[$key] = Schema::sanitize($raw, $f);
        }
        Settings::save($values);
        return $errors;
    }

    /* ------------------------------------------------------------ Security */

    public static function security(): void
    {
        $tabs = Schema::groups()['security'];
        if (($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'POST') {
            self::saveFields($tabs['security']['fields']);
            Logger::log('security_settings_saved', '', 'notice');
            self::back('security', 'success', 'تنظیمات امنیتی ذخیره شد.');
        }
        self::render('security', [
            'fields' => $tabs['security']['fields'],
            'values' => Settings::all(),
            'admins' => DB::all('SELECT `id`,`username`,`email`,`display_name`,`is_active`,`last_login_at`,`last_login_ip`,`created_at` FROM ' . DB::t('admins') . ' ORDER BY `id`'),
        ]);
    }

    public static function changePassword(): void
    {
        $admin = Auth::admin();
        $current = is_string($_POST['current_password'] ?? null) ? $_POST['current_password'] : '';
        $new = is_string($_POST['new_password'] ?? null) ? $_POST['new_password'] : '';
        $confirm = is_string($_POST['confirm_password'] ?? null) ? $_POST['confirm_password'] : '';

        if (!$admin || !password_verify($current, (string) $admin['password_hash'])) {
            Logger::log('password_change_failed', 'wrong current password', 'warning');
            self::back('security', 'error', 'رمز عبور فعلی اشتباه است.');
        }
        if ($new !== $confirm) {
            self::back('security', 'error', 'تکرار رمز عبور جدید مطابقت ندارد.');
        }
        if ($problem = Auth::passwordProblem($new, (string) $admin['username'])) {
            self::back('security', 'error', $problem);
        }
        $hash = password_hash($new, PASSWORD_DEFAULT);
        DB::update('admins', ['password_hash' => $hash, 'updated_at' => date('Y-m-d H:i:s')], (int) $admin['id']);
        Auth::refreshStamp($hash);
        Logger::log('password_changed', '', 'notice');
        self::back('security', 'success', 'رمز عبور تغییر کرد. سایر نشست‌های فعال شما خارج شدند.');
    }

    public static function addAdmin(): void
    {
        $username = trim(input($_POST, 'username'));
        $email = trim(input($_POST, 'email'));
        $password = is_string($_POST['password'] ?? null) ? $_POST['password'] : '';
        if (!preg_match('/^[A-Za-z0-9_.\-]{3,40}$/', $username)) {
            self::back('security', 'error', 'نام کاربری باید ۳ تا ۴۰ کاراکتر انگلیسی، عدد، نقطه، خط تیره یا زیرخط باشد.');
        }
        if ($email !== '' && !filter_var($email, FILTER_VALIDATE_EMAIL)) {
            self::back('security', 'error', 'ایمیل معتبر نیست.');
        }
        if ($problem = Auth::passwordProblem($password, $username)) {
            self::back('security', 'error', $problem);
        }
        if (DB::value('SELECT COUNT(*) FROM ' . DB::t('admins') . ' WHERE `username`=?', [$username])) {
            self::back('security', 'error', 'این نام کاربری قبلاً ثبت شده است.');
        }
        DB::insert('admins', ['username' => $username, 'email' => $email, 'display_name' => $username, 'password_hash' => password_hash($password, PASSWORD_DEFAULT), 'is_active' => 1, 'created_at' => date('Y-m-d H:i:s')]);
        Logger::log('admin_created', 'user:' . $username, 'notice');
        self::back('security', 'success', 'مدیر جدید اضافه شد.');
    }

    public static function toggleAdmin(string $id): void
    {
        $id = (int) $id;
        if ($id === Auth::id()) {
            self::back('security', 'error', 'نمی‌توانید حساب خودتان را غیرفعال کنید.');
        }
        $row = DB::find('admins', $id);
        if ($row) {
            DB::update('admins', ['is_active' => (int) $row['is_active'] === 1 ? 0 : 1, 'updated_at' => date('Y-m-d H:i:s')], $id);
            Logger::log('admin_toggled', 'user:' . $row['username'], 'notice');
        }
        self::back('security', 'success', 'وضعیت مدیر تغییر کرد.');
    }

    public static function deleteAdmin(string $id): void
    {
        $id = (int) $id;
        if ($id === Auth::id()) {
            self::back('security', 'error', 'نمی‌توانید حساب خودتان را حذف کنید.');
        }
        $row = DB::find('admins', $id);
        if ($row) {
            DB::delete('admins', $id);
            Logger::log('admin_deleted', 'user:' . $row['username'], 'notice');
        }
        self::back('security', 'success', 'مدیر حذف شد.');
    }

    public static function logs(): void
    {
        $page = max(1, (int) ($_GET['page'] ?? 1));
        $event = (string) preg_replace('/[^a-z_]/', '', input($_GET, 'event'));
        $where = $event !== '' ? ' WHERE l.`event`=?' : '';
        $params = $event !== '' ? [$event] : [];
        $total = (int) DB::value('SELECT COUNT(*) FROM ' . DB::t('logs') . ' l' . $where, $params);
        $rows = DB::all(
            'SELECT l.*, a.`username` FROM ' . DB::t('logs') . ' l LEFT JOIN ' . DB::t('admins') . ' a ON a.`id`=l.`admin_id`' . $where
            . ' ORDER BY l.`id` DESC LIMIT 50 OFFSET ' . (($page - 1) * 50),
            $params
        );
        self::render('logs', [
            'rows'   => $rows,
            'page'   => $page,
            'pages'  => max(1, (int) ceil($total / 50)),
            'event'  => $event,
            'events' => array_column(DB::all('SELECT DISTINCT `event` FROM ' . DB::t('logs') . ' ORDER BY `event`'), 'event'),
        ]);
    }

    public static function clearCache(): void
    {
        $n = Cache::flushPages();
        Settings::flush();
        Logger::log('cache_cleared', (string) $n);
        self::back(input($_POST, 'back') === 'security' ? 'security' : '', 'success', 'کش سایت پاک شد.');
    }

    /** AJAX image upload for the rich-text editor. */
    public static function uploadImage(): void
    {
        header('Content-Type: application/json; charset=utf-8');
        try {
            if (!isset($_FILES['file']) || !is_array($_FILES['file'])) {
                throw new \RuntimeException('فایلی ارسال نشد.');
            }
            $rel = Uploader::image($_FILES['file']);
            Logger::log('upload', $rel);
            echo json_encode(['ok' => true, 'url' => upload_url($rel)], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        } catch (\RuntimeException $e) {
            http_response_code(422);
            echo json_encode(['ok' => false, 'error' => $e->getMessage()], JSON_UNESCAPED_UNICODE);
        }
    }

    public static function notFound(): void
    {
        self::render('message', ['title' => 'صفحه پیدا نشد', 'message' => 'صفحه مورد نظر در پنل مدیریت وجود ندارد.'], 404);
    }

    public static function csrfFailed(): void
    {
        Logger::log('csrf_failed', (string) ($_SERVER['REQUEST_URI'] ?? ''), 'warning');
        http_response_code(403);
        header('Content-Type: text/html; charset=utf-8');
        echo View::render('admin/message', [
            'title'   => 'نشست منقضی شده است',
            'message' => 'برای امنیت، این درخواست پذیرفته نشد (توکن CSRF نامعتبر). صفحه را دوباره باز کرده و مجدداً تلاش کنید.',
            'admin'   => null,
            'flash'   => [],
        ], 'admin/layout');
    }

    /* ------------------------------------------------------------ Utils */

    public static function bytes(int $b): string
    {
        $units = ['بایت', 'کیلوبایت', 'مگابایت', 'گیگابایت'];
        $i = 0;
        $v = (float) $b;
        while ($v >= 1024 && $i < 3) {
            $v /= 1024;
            ++$i;
        }
        return fa_num(number_format($v, $i ? 1 : 0)) . ' ' . $units[$i];
    }

    public static function dirSize(string $dir): int
    {
        $size = 0;
        if (!is_dir($dir)) {
            return 0;
        }
        $it = new \RecursiveIteratorIterator(new \RecursiveDirectoryIterator($dir, \FilesystemIterator::SKIP_DOTS));
        foreach ($it as $file) {
            if ($file->isFile()) {
                $size += (int) $file->getSize();
            }
        }
        return $size;
    }
}
