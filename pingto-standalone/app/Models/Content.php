<?php

declare(strict_types=1);

namespace App\Models;

use App\Core\DB;

/**
 * Read-side queries used by the public site (all prepared statements).
 */
final class Content
{
    private static array $memo = [];

    private static function memo(string $key, callable $fn): mixed
    {
        if (!array_key_exists($key, self::$memo)) {
            self::$memo[$key] = $fn();
        }
        return self::$memo[$key];
    }

    public static function faqs(int $limit = 0): array
    {
        return self::memo('faqs' . $limit, static function () use ($limit) {
            $sql = 'SELECT `id`,`question`,`answer` FROM ' . DB::t('faq') . ' WHERE `is_active`=1 ORDER BY `sort_order` ASC, `id` ASC';
            if ($limit > 0) {
                $sql .= ' LIMIT ' . (int) $limit;
            }
            return DB::all($sql);
        });
    }

    public static function games(): array
    {
        return self::memo('games', static fn () => DB::all('SELECT * FROM ' . DB::t('games') . ' WHERE `is_active`=1 ORDER BY `sort_order` ASC, `id` ASC'));
    }

    public static function game(string $slug): ?array
    {
        return DB::one('SELECT * FROM ' . DB::t('games') . ' WHERE `slug`=? AND `is_active`=1 LIMIT 1', [$slug]);
    }

    public static function currentDownload(): ?array
    {
        return self::memo('dl', static fn () => DB::one('SELECT * FROM ' . DB::t('downloads') . ' WHERE `is_current`=1 ORDER BY `release_date` DESC, `id` DESC LIMIT 1')
            ?? DB::one('SELECT * FROM ' . DB::t('downloads') . ' ORDER BY `release_date` DESC, `id` DESC LIMIT 1'));
    }

    public static function releases(int $limit = 10): array
    {
        return DB::all('SELECT * FROM ' . DB::t('downloads') . ' ORDER BY `release_date` DESC, `id` DESC LIMIT ' . (int) $limit);
    }

    public static function categories(): array
    {
        return self::memo('cats', static fn () => DB::all(
            'SELECT c.*, (SELECT COUNT(*) FROM ' . DB::t('tutorials') . " t WHERE t.`category_id`=c.`id` AND t.`status`='published' AND t.`published_at`<=?) AS `total` FROM "
            . DB::t('tutorial_categories') . ' c ORDER BY c.`sort_order` ASC, c.`id` ASC',
            [date('Y-m-d H:i:s')]
        ));
    }

    public static function category(string $slug): ?array
    {
        return DB::one('SELECT * FROM ' . DB::t('tutorial_categories') . ' WHERE `slug`=? LIMIT 1', [$slug]);
    }

    /**
     * @return array{items: array, total: int}
     */
    public static function tutorials(int $page = 1, int $per = 9, int $categoryId = 0, string $search = ''): array
    {
        $where = "t.`status`='published' AND t.`published_at`<=?";
        $params = [date('Y-m-d H:i:s')];
        if ($categoryId > 0) {
            $where .= ' AND t.`category_id`=?';
            $params[] = $categoryId;
        }
        if ($search !== '') {
            $where .= ' AND (t.`title` LIKE ? OR t.`excerpt` LIKE ?)';
            $like = '%' . addcslashes($search, '%_\\') . '%';
            $params[] = $like;
            $params[] = $like;
        }
        $total = (int) DB::value('SELECT COUNT(*) FROM ' . DB::t('tutorials') . ' t WHERE ' . $where, $params);
        $offset = max(0, ($page - 1) * $per);
        $items = DB::all(
            'SELECT t.`id`,t.`title`,t.`slug`,t.`excerpt`,t.`cover`,t.`published_at`,t.`updated_at`,c.`name` AS `category_name`,c.`slug` AS `category_slug` FROM '
            . DB::t('tutorials') . ' t LEFT JOIN ' . DB::t('tutorial_categories') . ' c ON c.`id`=t.`category_id` WHERE ' . $where
            . ' ORDER BY t.`published_at` DESC, t.`id` DESC LIMIT ' . (int) $per . ' OFFSET ' . (int) $offset,
            $params
        );
        return ['items' => $items, 'total' => $total];
    }

    public static function tutorial(string $slug): ?array
    {
        return DB::one(
            'SELECT t.*, c.`name` AS `category_name`, c.`slug` AS `category_slug` FROM ' . DB::t('tutorials') . ' t LEFT JOIN '
            . DB::t('tutorial_categories') . " c ON c.`id`=t.`category_id` WHERE t.`slug`=? AND t.`status`='published' AND t.`published_at`<=? LIMIT 1",
            [$slug, date('Y-m-d H:i:s')]
        );
    }

    /** @return array{prev:?array,next:?array} */
    public static function adjacentTutorials(array $t): array
    {
        $base = 'SELECT `title`,`slug` FROM ' . DB::t('tutorials') . " WHERE `status`='published' AND `published_at`<=? AND ";
        $now = date('Y-m-d H:i:s');
        return [
            'prev' => DB::one($base . '(`published_at`<? OR (`published_at`=? AND `id`<?)) ORDER BY `published_at` DESC, `id` DESC LIMIT 1', [$now, $t['published_at'], $t['published_at'], (int) $t['id']]),
            'next' => DB::one($base . '(`published_at`>? OR (`published_at`=? AND `id`>?)) ORDER BY `published_at` ASC, `id` ASC LIMIT 1', [$now, $t['published_at'], $t['published_at'], (int) $t['id']]),
        ];
    }

    public static function page(string $slug): ?array
    {
        return DB::one('SELECT * FROM ' . DB::t('pages') . " WHERE `slug`=? AND `status`='published' LIMIT 1", [$slug]);
    }

    public static function footerPages(): array
    {
        return self::memo('fpages', static fn () => DB::all('SELECT `title`,`slug` FROM ' . DB::t('pages') . " WHERE `status`='published' AND `in_footer`=1 ORDER BY `sort_order` ASC, `id` ASC"));
    }
}
