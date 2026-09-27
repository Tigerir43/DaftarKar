<?php

declare(strict_types=1);

namespace App\Controllers\Admin;

use App\Core\DB;
use App\Core\Logger;
use PDO;

/**
 * Database backups: pure-PHP SQL dump (no mysqldump / exec needed on shared
 * hosting), gzip-compressed, stored in the private storage folder and
 * streamed only to logged-in admins. Optional ZIP of uploaded images.
 */
final class Backup
{
    private const DIR = PT_STORAGE . '/backups';
    private const TABLES = ['admins', 'users', 'settings', 'pages', 'faq', 'tutorial_categories', 'tutorials', 'games', 'downloads', 'logs'];

    public static function index(): void
    {
        $files = [];
        foreach (glob(self::DIR . '/pingto-*') ?: [] as $f) {
            $files[] = ['name' => basename($f), 'size' => (int) filesize($f), 'time' => (int) filemtime($f)];
        }
        usort($files, static fn ($a, $b) => $b['time'] <=> $a['time']);
        Panel::render('backup', ['files' => $files, 'zip' => class_exists(\ZipArchive::class), 'gz' => function_exists('gzopen')]);
    }

    public static function create(): void
    {
        @set_time_limit(300);
        $stamp = date('Y-m-d_His') . '_' . bin2hex(random_bytes(6));
        try {
            if (input($_POST, 'type') === 'uploads') {
                $name = self::zipUploads('pingto-uploads_' . $stamp . '.zip');
            } else {
                $name = self::dump('pingto-db_' . $stamp . '.sql' . (function_exists('gzopen') ? '.gz' : ''));
            }
            self::prune();
            Logger::log('backup_created', $name, 'notice');
            Panel::back('backup', 'success', 'نسخه پشتیبان ساخته شد: ' . $name);
        } catch (\Throwable $e) {
            error_log('[Pingto] backup failed: ' . $e->getMessage());
            Panel::back('backup', 'error', 'ساخت نسخه پشتیبان ناموفق بود: ' . $e->getMessage());
        }
    }

    public static function download(): void
    {
        $file = self::resolve(input($_GET, 'f'));
        if ($file === null) {
            Panel::notFound();
            return;
        }
        Logger::log('backup_downloaded', basename($file), 'notice');
        while (ob_get_level() > 0) {
            ob_end_clean();
        }
        header('Content-Type: application/octet-stream');
        header('Content-Disposition: attachment; filename="' . basename($file) . '"');
        header('Content-Length: ' . filesize($file));
        header('X-Content-Type-Options: nosniff');
        readfile($file);
        exit;
    }

    public static function delete(): void
    {
        $file = self::resolve(input($_POST, 'f'));
        if ($file !== null) {
            @unlink($file);
            Logger::log('backup_deleted', basename($file), 'notice');
        }
        Panel::back('backup', 'success', 'فایل پشتیبان حذف شد.');
    }

    /** Validates a backup file name (no path traversal). */
    private static function resolve(string $name): ?string
    {
        if (!preg_match('/^pingto-(db|uploads)_\d{4}-\d{2}-\d{2}_\d{6}_[a-f0-9]{12}\.(sql|sql\.gz|zip)$/', $name)) {
            return null;
        }
        $path = self::DIR . '/' . $name;
        return is_file($path) ? $path : null;
    }

    /** Keeps the newest 10 files so backups cannot exhaust the 200 MB quota. */
    private static function prune(): void
    {
        $files = glob(self::DIR . '/pingto-*') ?: [];
        usort($files, static fn ($a, $b) => filemtime($b) <=> filemtime($a));
        foreach (array_slice($files, 10) as $old) {
            @unlink($old);
        }
    }

    private static function dump(string $name): string
    {
        $path = self::DIR . '/' . $name;
        $gz = str_ends_with($name, '.gz');
        $h = $gz ? gzopen($path, 'wb6') : fopen($path, 'wb');
        if (!$h) {
            throw new \RuntimeException('پوشه storage/backups قابل نوشتن نیست.');
        }
        $write = static fn (string $s) => $gz ? gzwrite($h, $s) : fwrite($h, $s);
        $pdo = DB::pdo();

        $write("-- Pingto database backup\n-- Created: " . date('Y-m-d H:i:s') . "\n-- Server: " . $pdo->getAttribute(PDO::ATTR_SERVER_VERSION) . "\n\n");
        $write("SET NAMES utf8mb4;\nSET FOREIGN_KEY_CHECKS=0;\nSET SQL_MODE='NO_AUTO_VALUE_ON_ZERO';\n\n");

        foreach (self::TABLES as $t) {
            $table = DB::t($t);
            $create = DB::one('SHOW CREATE TABLE ' . $table);
            if (!$create) {
                continue;
            }
            $write("DROP TABLE IF EXISTS {$table};\n" . array_values($create)[1] . ";\n\n");

            $stmt = $pdo->query('SELECT * FROM ' . $table);
            $batch = [];
            while ($row = $stmt->fetch(PDO::FETCH_ASSOC)) {
                $vals = array_map(static fn ($v) => $v === null ? 'NULL' : (is_int($v) || is_float($v) ? (string) $v : $pdo->quote((string) $v)), $row);
                $batch[] = '(' . implode(',', $vals) . ')';
                if (count($batch) >= 100) {
                    $write('INSERT INTO ' . $table . ' VALUES ' . implode(",\n", $batch) . ";\n");
                    $batch = [];
                }
            }
            if ($batch) {
                $write('INSERT INTO ' . $table . ' VALUES ' . implode(",\n", $batch) . ";\n");
            }
            $write("\n");
        }
        $write("SET FOREIGN_KEY_CHECKS=1;\n");
        $gz ? gzclose($h) : fclose($h);
        @chmod($path, 0600);
        return $name;
    }

    private static function zipUploads(string $name): string
    {
        if (!class_exists(\ZipArchive::class)) {
            throw new \RuntimeException('افزونه ZipArchive روی هاست فعال نیست.');
        }
        $path = self::DIR . '/' . $name;
        $zip = new \ZipArchive();
        if ($zip->open($path, \ZipArchive::CREATE | \ZipArchive::OVERWRITE) !== true) {
            throw new \RuntimeException('ساخت فایل ZIP ممکن نشد.');
        }
        $it = new \RecursiveIteratorIterator(new \RecursiveDirectoryIterator(PT_UPLOADS, \FilesystemIterator::SKIP_DOTS));
        foreach ($it as $file) {
            if ($file->isFile()) {
                $zip->addFile($file->getPathname(), 'uploads/' . ltrim(str_replace('\\', '/', substr($file->getPathname(), strlen(PT_UPLOADS))), '/'));
            }
        }
        $zip->close();
        @chmod($path, 0600);
        return $name;
    }
}
