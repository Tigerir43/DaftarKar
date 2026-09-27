<?php

declare(strict_types=1);

namespace App\Core;

/**
 * Synchroniser-token CSRF protection. Every state-changing request (POST)
 * in the admin panel and installer must carry a valid token.
 */
final class Csrf
{
    public static function token(): string
    {
        if (empty($_SESSION['_csrf']) || !is_string($_SESSION['_csrf'])) {
            $_SESSION['_csrf'] = bin2hex(random_bytes(32));
        }
        return $_SESSION['_csrf'];
    }

    public static function field(): string
    {
        return '<input type="hidden" name="_token" value="' . e(self::token()) . '">';
    }

    public static function valid(?string $token): bool
    {
        $expected = $_SESSION['_csrf'] ?? '';
        return is_string($token) && is_string($expected) && $expected !== '' && hash_equals($expected, $token);
    }

    public static function rotate(): void
    {
        $_SESSION['_csrf'] = bin2hex(random_bytes(32));
    }

    /** Also rejects cross-site form posts using the Origin header when present. */
    public static function check(): bool
    {
        $origin = (string) ($_SERVER['HTTP_ORIGIN'] ?? '');
        if ($origin !== '' && $origin !== 'null') {
            $host = strtolower((string) parse_url($origin, PHP_URL_HOST));
            $self = strtolower((string) preg_replace('/:\d+$/', '', (string) ($_SERVER['HTTP_HOST'] ?? '')));
            if ($host !== $self) {
                return false;
            }
        }
        return self::valid(isset($_POST['_token']) && is_string($_POST['_token']) ? $_POST['_token'] : null);
    }
}
