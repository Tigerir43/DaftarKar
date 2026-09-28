<?php

declare(strict_types=1);

namespace App\Core;

/**
 * Key/value site settings stored in the `settings` table (the single source
 * of truth), merged with the defaults from Schema and cached as a JSON file.
 *
 * The cache is JSON on purpose: a PHP-file cache can be served stale by
 * OPcache on hosts with validate_timestamps=0 / long revalidate_freq, which
 * would make saved settings appear "locked".
 */
final class Settings
{
    /** Bump when a data migration is added to migrate(). */
    public const DATA_VERSION = 2;

    private static ?array $values = null;

    private static function cacheFile(): string
    {
        return PT_STORAGE . '/cache/settings.json';
    }

    public static function all(): array
    {
        if (self::$values !== null) {
            return self::$values;
        }

        $saved = null;
        $file = self::cacheFile();
        if (is_file($file)) {
            $json = @file_get_contents($file);
            $saved = is_string($json) ? json_decode($json, true) : null;
        }

        if (!is_array($saved)) {
            $saved = pt_installed() ? self::load() : [];
        }

        self::$values = array_merge(Schema::defaults(), $saved);
        return self::$values;
    }

    public static function get(string $key, mixed $fallback = ''): mixed
    {
        return self::all()[$key] ?? $fallback;
    }

    /** Reads every stored setting from the database (runs pending migrations first). */
    private static function load(): array
    {
        $saved = self::rows();
        if ((int) ($saved['data_version'] ?? 1) < self::DATA_VERSION) {
            self::migrate($saved);
            $saved = self::rows();
        }
        self::writeCache($saved);
        return $saved;
    }

    private static function rows(): array
    {
        $saved = [];
        foreach (DB::all('SELECT `name`, `value` FROM ' . DB::t('settings')) as $row) {
            $decoded = json_decode((string) $row['value'], true);
            $saved[$row['name']] = json_last_error() === JSON_ERROR_NONE ? $decoded : $row['value'];
        }
        return $saved;
    }

    /**
     * One-time data migrations for existing installs.
     *
     * v2: the site name had copies in logo_text / org_name (written by the
     * installer) and a hard-coded homepage title in site_title, so changing
     * «نام سایت» did not change the header, the homepage <title> or schema.
     * Copies equal to the name (or to the old defaults) are cleared so they
     * follow site_name again; genuinely custom values are kept.
     */
    private static function migrate(array $saved): void
    {
        $name = trim((string) ($saved['site_name'] ?? ''));
        $changes = ['data_version' => self::DATA_VERSION];
        $follows = static fn ($v): bool => in_array(trim((string) $v), [$name, 'پینگتو', ''], true);

        foreach (['logo_text', 'org_name'] as $key) {
            if (array_key_exists($key, $saved) && $follows($saved[$key])) {
                $changes[$key] = '';
            }
        }
        if (array_key_exists('site_title', $saved)) {
            $title = trim((string) $saved['site_title']);
            $oldDefaults = ['پینگتو | اتصال پایدارتر، تجربه بهتر در بازی', $name . ' | اتصال پایدارتر، تجربه بهتر در بازی', $name, ''];
            if (in_array($title, $oldDefaults, true)) {
                $changes['site_title'] = '';
            }
        }
        self::write($changes);
    }

    /**
     * Upserts several settings at once.
     *
     * @param array<string, mixed> $values
     */
    public static function save(array $values): void
    {
        $values['settings_updated_at'] = date('Y-m-d H:i:s');
        self::write($values);
        self::flush();
    }

    private static function write(array $values): void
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
    }

    /** Drops the in-memory copy, the settings cache and every cached page. */
    public static function flush(): void
    {
        self::$values = null;
        foreach ([self::cacheFile(), PT_STORAGE . '/cache/settings.php'] as $file) {
            if (is_file($file)) {
                @unlink($file);
            }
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
        $json = json_encode($saved, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        if ($json !== false && @file_put_contents($tmp, $json, LOCK_EX) !== false) {
            @rename($tmp, self::cacheFile());
        }
    }
}
