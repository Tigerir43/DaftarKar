<?php
/**
 * Application bootstrap: constants, autoloader, config, error handling.
 *
 * Every entry point (public front controller, /admin, /install) includes
 * this file first.
 */

declare(strict_types=1);

if (PHP_VERSION_ID < 80200) {
    http_response_code(500);
    exit('Pingto requires PHP 8.2 or newer.');
}

define('PT_ROOT', dirname(__DIR__));
define('PT_APP', PT_ROOT . '/app');
define('PT_CONFIG', PT_ROOT . '/config/config.php');
define('PT_STORAGE', PT_ROOT . '/storage');
define('PT_UPLOADS', PT_ROOT . '/public/uploads');
define('PT_LOCK', PT_STORAGE . '/install.lock');
define('PT_VERSION', '2.0.0');

spl_autoload_register(static function (string $class): void {
    if (!str_starts_with($class, 'App\\')) {
        return;
    }
    $file = PT_APP . '/' . str_replace('\\', '/', substr($class, 4)) . '.php';
    if (is_file($file)) {
        require $file;
    }
});

require PT_APP . '/helpers.php';
require PT_APP . '/icons.php';

/**
 * Whether the installer has completed.
 */
function pt_installed(): bool
{
    return is_file(PT_CONFIG) && is_file(PT_LOCK);
}

$GLOBALS['pt_config'] = pt_installed() ? (array) require PT_CONFIG : [];

date_default_timezone_set((string) (pt_config('app.timezone') ?: 'Asia/Tehran'));
mb_internal_encoding('UTF-8');

// Never leak errors to visitors; log them to storage/logs instead.
$pt_debug = (bool) pt_config('app.debug');
error_reporting(E_ALL);
ini_set('display_errors', $pt_debug ? '1' : '0');
ini_set('log_errors', '1');
if (is_dir(PT_STORAGE . '/logs') && is_writable(PT_STORAGE . '/logs')) {
    ini_set('error_log', PT_STORAGE . '/logs/php-error.log');
}

set_exception_handler(static function (Throwable $e) use ($pt_debug): void {
    error_log('[Pingto] ' . $e::class . ': ' . $e->getMessage() . ' in ' . $e->getFile() . ':' . $e->getLine());
    if (!headers_sent()) {
        http_response_code(500);
        header('Content-Type: text/html; charset=utf-8');
    }
    echo '<!doctype html><html lang="fa" dir="rtl"><meta charset="utf-8"><title>خطا</title>'
        . '<body style="font-family:Tahoma,sans-serif;background:#050a18;color:#edf2ff;display:grid;place-items:center;min-height:90vh">'
        . '<div style="text-align:center"><h1>خطای داخلی سرور</h1><p>لطفاً چند لحظه بعد دوباره تلاش کنید.</p>'
        . ($pt_debug ? '<pre style="direction:ltr;text-align:left;white-space:pre-wrap">' . htmlspecialchars((string) $e, ENT_QUOTES) . '</pre>' : '')
        . '</div></body></html>';
});
