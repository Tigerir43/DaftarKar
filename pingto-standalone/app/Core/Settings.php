<?php

declare(strict_types=1);

namespace App\Core;

/**
 * Key/value site settings stored in the `settings` table, merged with the
 * defaults from app/schema.php and cached as a PHP file (OPcache friendly).
 */
final class Settings
{
    private static ?array $values = null;

    private static function cacheFile(): string
    {
        return PT_STORAGE . '/cache/settings.php';
    }

    public static function all(): array
    {
        if (self::$values !== null) {
            return self::$values;
        }

        $defaults = Schema::defaults();
        $saved = null;

        $file = self::cacheFile();
        if (is_file($file)) {
            $saved = @include $file;
        }

        if (!is_array($saved)) {
            $saved = [];
            if (pt_installed()) {
                foreach (DB::all('SELECT `name`, `value` FROM ' . DB::t('settings')) as $row) {
                    $decoded = json_decode((string) $row['value'], true);
                    $saved[$row['name']] = json_last_error() === JSON_ERROR_NONE ? $decoded : $row['value'];
                }
                self::writeCache($saved);
            }
        }

        self::$values = array_merge($defaults, $saved);
        return self::$values;
    }

    public static function get(string $key, mixed $fallback = ''): mixed
    {
        return self::all()[$key] ?? $fallback;
    }

    /**
     * Upserts several settings at once.
     *
     * @param array<string, mixed> $values
     */
    public static function save(array $values): void
    {
        $sql = 'INSERT INTO ' . DB::t('settings') . ' (`name`, `value`) VALUES (?, ?) ON DUPLICATE KEY UPDATE `value` = VALUES(`value`)';
        $pdo = DB::pdo();
        $pdo->beginTransaction();
        try {
            foreach ($values as $name => $value) {
                if (!preg_match('/^[a-z0-9_]{1,64}$/', (string) $name)) {
                    continue;
                }
                DB::run($sql, [(string) $name, json_encode($value, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES)]);
            }
            $pdo->commit();
        } catch (\Throwable $e) {
            $pdo->rollBack();
            throw $e;
        }
        self::flush();
    }

    public static function flush(): void
    {
        self::$values = null;
        $file = self::cacheFile();
        if (is_file($file)) {
            @unlink($file);
        }
        if (function_exists('opcache_invalidate')) {
            @opcache_invalidate($file, true);
        }
        Cache::flushPages();
    }

    private static function writeCache(array $saved): void
    {
        $dir = dirname(self::cacheFile());
        if (!is_dir($dir) || !is_writable($dir)) {
            return;
        }
        $tmp = $dir . '/settings.' . bin2hex(random_bytes(4)) . '.tmp';
        $code = "<?php\n// Generated cache — safe to delete.\nreturn " . var_export($saved, true) . ";\n";
        if (@file_put_contents($tmp, $code, LOCK_EX) !== false) {
            @rename($tmp, self::cacheFile());
        }
    }
}
