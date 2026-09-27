<?php

declare(strict_types=1);

namespace App\Core;

use PDO;
use PDOStatement;
use RuntimeException;

/**
 * Thin PDO wrapper. Every query uses prepared statements; identifiers
 * (table / column names) only ever come from code and are validated.
 */
final class DB
{
    private static ?PDO $pdo = null;
    private static string $prefix = '';

    public static function connect(array $cfg): PDO
    {
        $dsn = sprintf(
            'mysql:host=%s;port=%d;dbname=%s;charset=utf8mb4',
            $cfg['host'] ?? 'localhost',
            (int) ($cfg['port'] ?? 3306),
            $cfg['name'] ?? ''
        );

        return new PDO($dsn, (string) ($cfg['user'] ?? ''), (string) ($cfg['pass'] ?? ''), [
            PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES   => false,
            PDO::ATTR_STRINGIFY_FETCHES  => false,
            PDO::MYSQL_ATTR_INIT_COMMAND => "SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci, sql_mode='STRICT_TRANS_TABLES,NO_ENGINE_SUBSTITUTION'",
        ]);
    }

    public static function pdo(): PDO
    {
        if (self::$pdo === null) {
            $cfg = (array) pt_config('db');
            if (!$cfg) {
                throw new RuntimeException('Database is not configured.');
            }
            self::$prefix = self::cleanPrefix((string) ($cfg['prefix'] ?? ''));
            self::$pdo = self::connect($cfg);
        }
        return self::$pdo;
    }

    public static function usePdo(PDO $pdo, string $prefix): void
    {
        self::$pdo = $pdo;
        self::$prefix = self::cleanPrefix($prefix);
    }

    public static function cleanPrefix(string $prefix): string
    {
        return preg_match('/^[a-z0-9_]{0,12}$/i', $prefix) ? $prefix : 'pt_';
    }

    /** Prefixed, validated table name. */
    public static function t(string $table): string
    {
        self::pdo();
        if (!preg_match('/^[a-z_]+$/', $table)) {
            throw new RuntimeException('Invalid table name.');
        }
        return '`' . self::$prefix . $table . '`';
    }

    private static function col(string $name): string
    {
        if (!preg_match('/^[a-z_][a-z0-9_]*$/', $name)) {
            throw new RuntimeException('Invalid column name.');
        }
        return '`' . $name . '`';
    }

    public static function run(string $sql, array $params = []): PDOStatement
    {
        $stmt = self::pdo()->prepare($sql);
        foreach ($params as $key => $value) {
            $type = match (true) {
                is_int($value)  => PDO::PARAM_INT,
                is_bool($value) => PDO::PARAM_BOOL,
                $value === null => PDO::PARAM_NULL,
                default         => PDO::PARAM_STR,
            };
            $stmt->bindValue(is_int($key) ? $key + 1 : ':' . ltrim((string) $key, ':'), $value, $type);
        }
        $stmt->execute();
        return $stmt;
    }

    public static function all(string $sql, array $params = []): array
    {
        return self::run($sql, $params)->fetchAll();
    }

    public static function one(string $sql, array $params = []): ?array
    {
        $row = self::run($sql, $params)->fetch();
        return $row === false ? null : $row;
    }

    public static function value(string $sql, array $params = []): mixed
    {
        $v = self::run($sql, $params)->fetchColumn();
        return $v === false ? null : $v;
    }

    public static function insert(string $table, array $data): int
    {
        $cols = array_map([self::class, 'col'], array_keys($data));
        $marks = implode(',', array_fill(0, count($data), '?'));
        self::run('INSERT INTO ' . self::t($table) . ' (' . implode(',', $cols) . ') VALUES (' . $marks . ')', array_values($data));
        return (int) self::pdo()->lastInsertId();
    }

    public static function update(string $table, array $data, int $id): void
    {
        if (!$data) {
            return;
        }
        $set = implode(',', array_map(static fn ($c) => self::col($c) . '=?', array_keys($data)));
        $params = array_values($data);
        $params[] = $id;
        self::run('UPDATE ' . self::t($table) . ' SET ' . $set . ' WHERE `id`=?', $params);
    }

    public static function delete(string $table, int $id): void
    {
        self::run('DELETE FROM ' . self::t($table) . ' WHERE `id`=?', [$id]);
    }

    public static function find(string $table, int $id): ?array
    {
        return self::one('SELECT * FROM ' . self::t($table) . ' WHERE `id`=? LIMIT 1', [$id]);
    }
}
