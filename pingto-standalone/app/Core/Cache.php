<?php

declare(strict_types=1);

namespace App\Core;

/**
 * Full-page HTML cache for anonymous GET requests (visitors have no
 * accounts, so every public page is cacheable). Flushed on every admin save.
 */
final class Cache
{
    private static function dir(): string
    {
        return PT_STORAGE . '/cache/pages';
    }

    private static function file(string $path): string
    {
        return self::dir() . '/' . sha1($path) . '.html';
    }

    public static function enabled(): bool
    {
        return (string) Settings::get('page_cache', '1') === '1'
            && ($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'GET'
            && ($_SERVER['QUERY_STRING'] ?? '') === ''
            && is_dir(self::dir()) && is_writable(self::dir());
    }

    public static function get(string $path): ?string
    {
        $file = self::file($path);
        $ttl = max(60, (int) Settings::get('page_cache_ttl', 3600));
        if (is_file($file) && filemtime($file) > time() - $ttl) {
            $html = file_get_contents($file);
            return $html === false ? null : $html;
        }
        return null;
    }

    public static function put(string $path, string $html): void
    {
        if (count(glob(self::dir() . '/*.html') ?: []) >= 1000) {
            self::flushPages();
        }
        $tmp = self::dir() . '/' . bin2hex(random_bytes(6)) . '.tmp';
        if (@file_put_contents($tmp, $html, LOCK_EX) !== false) {
            @rename($tmp, self::file($path));
        }
    }

    /**
     * After an upgrade (new PT_VERSION) every cache is dropped once, so no
     * page rendered by the previous version is served and pending settings
     * migrations run on the next request.
     */
    public static function ensureVersion(): void
    {
        $marker = PT_STORAGE . '/cache/version';
        if (@file_get_contents($marker) === PT_VERSION) {
            return;
        }
        Settings::flush();
        if (is_writable(dirname($marker))) {
            @file_put_contents($marker, PT_VERSION, LOCK_EX);
        }
    }

    public static function flushPages(): int
    {
        $n = 0;
        foreach (array_merge(glob(self::dir() . '/*.html') ?: [], glob(self::dir() . '/*.tmp') ?: [], glob(self::dir() . '/*.xml') ?: []) as $file) {
            if (@unlink($file)) {
                ++$n;
            }
        }
        return $n;
    }
}
