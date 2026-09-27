<?php

declare(strict_types=1);

namespace App\Core;

/**
 * Admin authentication: password_hash()/password_verify(), brute-force
 * throttling (per IP and per username), session fixation protection,
 * idle / absolute timeouts and session invalidation on password change.
 */
final class Auth
{
    private static ?array $admin = null;

    public const MIN_PASSWORD = 10;

    public static function id(): int
    {
        return (int) ($_SESSION['admin_id'] ?? 0);
    }

    public static function admin(): ?array
    {
        return self::$admin;
    }

    /** Fingerprint of the current password hash: changing the password logs out every session. */
    private static function stamp(string $hash): string
    {
        return hash_hmac('sha256', $hash, (string) pt_config('app.key', 'pingto'));
    }

    private static function agent(): string
    {
        return hash('sha256', (string) ($_SERVER['HTTP_USER_AGENT'] ?? ''));
    }

    public static function check(): bool
    {
        if (session_status() !== PHP_SESSION_ACTIVE || self::id() <= 0) {
            return false;
        }

        $now = time();
        $idle = max(5, (int) Settings::get('session_idle_minutes', 30)) * 60;
        $absolute = 12 * 3600;

        if (($_SESSION['agent'] ?? '') !== self::agent()
            || $now - (int) ($_SESSION['last_active'] ?? 0) > $idle
            || $now - (int) ($_SESSION['login_at'] ?? 0) > $absolute) {
            self::logout();
            return false;
        }

        $admin = DB::one('SELECT * FROM ' . DB::t('admins') . ' WHERE `id`=? AND `is_active`=1 LIMIT 1', [self::id()]);
        if (!$admin || !hash_equals(self::stamp((string) $admin['password_hash']), (string) ($_SESSION['stamp'] ?? ''))) {
            self::logout();
            return false;
        }

        // Rotate the session id periodically.
        if ($now - (int) ($_SESSION['rotated_at'] ?? 0) > 900) {
            Session::regenerate();
            $_SESSION['rotated_at'] = $now;
        }

        $_SESSION['last_active'] = $now;
        self::$admin = $admin;
        return true;
    }

    /** Seconds remaining in the lockout for this IP / username (0 = allowed). */
    public static function lockedFor(string $username): int
    {
        $max = max(3, (int) Settings::get('login_max_attempts', 5));
        $window = max(1, (int) Settings::get('login_lockout_minutes', 15)) * 60;
        $since = date('Y-m-d H:i:s', time() - $window);

        $byIp = (int) DB::value(
            'SELECT COUNT(*) FROM ' . DB::t('logs') . " WHERE `event`='login_failed' AND `ip`=? AND `created_at`>=?",
            [Logger::ip(), $since]
        );
        // Per-username limit is higher so a single attacker cannot trivially lock out the owner.
        $byUser = (int) DB::value(
            'SELECT COUNT(*) FROM ' . DB::t('logs') . " WHERE `event`='login_failed' AND `message`=? AND `created_at`>=?",
            ['user:' . mb_substr($username, 0, 60), $since]
        );

        if ($byIp < $max && $byUser < $max * 3) {
            return 0;
        }
        $last = (string) DB::value(
            'SELECT MAX(`created_at`) FROM ' . DB::t('logs') . " WHERE `event`='login_failed' AND (`ip`=? OR `message`=?)",
            [Logger::ip(), 'user:' . mb_substr($username, 0, 60)]
        );
        return max(1, strtotime($last) + $window - time());
    }

    /**
     * @return true|string True on success, otherwise an error message.
     */
    public static function attempt(string $username, string $password): bool|string
    {
        $username = mb_substr(trim($username), 0, 60);

        $wait = self::lockedFor($username);
        if ($wait > 0) {
            Logger::log('login_blocked', 'user:' . $username, 'warning', 0);
            return 'به دلیل تلاش‌های ناموفق متعدد، ورود موقتاً مسدود شده است. ' . fa_num((string) (int) ceil($wait / 60)) . ' دقیقه دیگر دوباره تلاش کنید.';
        }

        $admin = DB::one('SELECT * FROM ' . DB::t('admins') . ' WHERE `username`=? LIMIT 1', [$username]);

        // Verify against a dummy hash when the user does not exist (constant-ish timing).
        $hash = $admin['password_hash'] ?? '$2y$10$dX/Z7pQEd6hAggTyAG0NCOZDZsx/TmKsldGnL/f16JpOEPFCXPVZW';
        $ok = password_verify($password, (string) $hash) && $admin && (int) $admin['is_active'] === 1;

        if (!$ok) {
            Logger::log('login_failed', 'user:' . $username, 'warning', 0);
            usleep(random_int(250000, 600000));
            return 'نام کاربری یا رمز عبور اشتباه است.';
        }

        if (password_needs_rehash((string) $admin['password_hash'], PASSWORD_DEFAULT)) {
            $admin['password_hash'] = password_hash($password, PASSWORD_DEFAULT);
            DB::update('admins', ['password_hash' => $admin['password_hash']], (int) $admin['id']);
        }

        // Session fixation protection.
        Session::regenerate();
        Csrf::rotate();
        $now = time();
        $_SESSION['admin_id'] = (int) $admin['id'];
        $_SESSION['agent'] = self::agent();
        $_SESSION['stamp'] = self::stamp((string) $admin['password_hash']);
        $_SESSION['login_at'] = $now;
        $_SESSION['last_active'] = $now;
        $_SESSION['rotated_at'] = $now;

        DB::update('admins', ['last_login_at' => date('Y-m-d H:i:s'), 'last_login_ip' => Logger::ip()], (int) $admin['id']);
        Logger::log('login_success', 'user:' . $username, 'info', (int) $admin['id']);
        return true;
    }

    public static function logout(): void
    {
        if (session_status() === PHP_SESSION_ACTIVE) {
            Session::destroy();
        }
        self::$admin = null;
    }

    /** Re-binds the current session after the logged-in admin changes their own password. */
    public static function refreshStamp(string $newHash): void
    {
        Session::regenerate();
        $_SESSION['stamp'] = self::stamp($newHash);
    }

    public static function passwordProblem(string $password, string $username = ''): ?string
    {
        if (mb_strlen($password) < self::MIN_PASSWORD) {
            return 'رمز عبور باید حداقل ' . fa_num(self::MIN_PASSWORD) . ' کاراکتر باشد.';
        }
        if (mb_strlen($password) > 200) {
            return 'رمز عبور بیش از حد طولانی است.';
        }
        if (!preg_match('/\p{L}/u', $password) || !preg_match('/\p{N}/u', $password)) {
            return 'رمز عبور باید ترکیبی از حروف و اعداد باشد.';
        }
        if ($username !== '' && mb_stripos($password, $username) !== false) {
            return 'رمز عبور نباید شامل نام کاربری باشد.';
        }
        return null;
    }
}
