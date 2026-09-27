<?php

declare(strict_types=1);

namespace App\Core;

/**
 * Hardened PHP session (admin panel and installer only — the public site
 * never starts a session, which keeps it fully cacheable).
 */
final class Session
{
    public static function start(string $name = 'PT_ADMIN'): void
    {
        if (session_status() === PHP_SESSION_ACTIVE) {
            return;
        }

        $dir = PT_STORAGE . '/sessions';
        if (is_dir($dir) && is_writable($dir)) {
            // Private session store: other accounts on a shared server cannot read it.
            session_save_path($dir);
            ini_set('session.gc_probability', '1');
            ini_set('session.gc_divisor', '100');
            ini_set('session.gc_maxlifetime', '43200');
        }

        ini_set('session.use_strict_mode', '1');
        ini_set('session.use_only_cookies', '1');
        ini_set('session.use_trans_sid', '0');
        ini_set('session.cookie_httponly', '1');
        ini_set('session.sid_length', '48');
        ini_set('session.sid_bits_per_character', '6');
        ini_set('session.cache_limiter', 'nocache');

        session_name($name);
        session_set_cookie_params([
            'lifetime' => 0,
            'path'     => (pt_base_path() ?: '') . ($name === 'PT_ADMIN' ? '/admin/' : '/'),
            'domain'   => '',
            'secure'   => pt_is_https(),
            'httponly' => true,
            'samesite' => 'Strict',
        ]);
        session_start();
    }

    public static function get(string $key, mixed $default = null): mixed
    {
        return $_SESSION[$key] ?? $default;
    }

    public static function set(string $key, mixed $value): void
    {
        $_SESSION[$key] = $value;
    }

    public static function forget(string $key): void
    {
        unset($_SESSION[$key]);
    }

    public static function regenerate(): void
    {
        session_regenerate_id(true);
    }

    public static function destroy(): void
    {
        $_SESSION = [];
        if (ini_get('session.use_cookies')) {
            $p = session_get_cookie_params();
            setcookie(session_name(), '', [
                'expires'  => time() - 42000,
                'path'     => $p['path'],
                'domain'   => $p['domain'],
                'secure'   => $p['secure'],
                'httponly' => $p['httponly'],
                'samesite' => 'Strict',
            ]);
        }
        session_destroy();
    }

    /** One-time flash message. */
    public static function flash(string $type, string $message): void
    {
        $_SESSION['_flash'][] = [$type, $message];
    }

    /** @return array<int, array{0:string,1:string}> */
    public static function takeFlash(): array
    {
        $f = $_SESSION['_flash'] ?? [];
        unset($_SESSION['_flash']);
        return $f;
    }
}
