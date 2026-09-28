<?php

declare(strict_types=1);

namespace App\Controllers;

use App\Core\Cache;
use App\Core\DB;
use App\Core\Response;
use App\Core\Seo;
use App\Core\Settings;
use App\Core\View;
use App\Models\Content;

/**
 * Public website controller.
 */
final class Site
{
    private const PER_PAGE = 9;

    /** Renders a page inside the site layout and sends it (with page cache). */
    private static function send(string $view, array $data, int $status = 200): void
    {
        $GLOBALS['pt_view'] = $data['context'] ?? '';
        $html = View::render($view, $data);

        http_response_code($status);
        header('Content-Type: text/html; charset=utf-8');
        Response::csp();
        header('Cache-Control: public, max-age=0, must-revalidate');

        // Only canonical URLs are cached, so encoded / case variants of a slug
        // can never multiply cache files on a small hosting quota.
        $path = \App\Core\Router::path();
        $canonical = (string) ($data['seo']['canonical'] ?? '');
        if ($status === 200 && Cache::enabled() && $canonical === pt_site_url() . ($path === '/' ? '/' : $path)) {
            Cache::put($path, $html);
        }
        echo $html;
    }

    public static function home(): void
    {
        $faqs = opt_on('show_faq') ? Content::faqs() : [];
        self::send('home/index', [
            'context' => 'home',
            'faqs'    => $faqs,
            'games'   => Content::games(),
            'release' => Content::currentDownload(),
            'seo'     => [
                'title'       => Seo::title(),
                'description' => (string) (opt('meta_description') ?: opt('hero_text')),
                'keywords'    => (string) opt('meta_keywords'),
                'canonical'   => abs_url('/'),
                'software'    => true,
                'faqs'        => $faqs,
            ],
        ]);
    }

    public static function download(): void
    {
        $faqs = Content::faqs(6);
        $title = (string) opt('dl_page_title', 'دانلود پینگتو');
        self::send('pages/download', [
            'context'  => 'download',
            'faqs'     => $faqs,
            'release'  => Content::currentDownload(),
            'releases' => Content::releases(8),
            'seo'      => [
                'title'       => Seo::title($title),
                'description' => (string) opt('dl_page_text'),
                'canonical'   => abs_url('download'),
                'software'    => true,
                'faqs'        => $faqs,
                'breadcrumbs' => [['خانه', abs_url('/')], [$title, abs_url('download')]],
            ],
        ]);
    }

    public static function tutorials(?string $categorySlug = null): void
    {
        $page = max(1, min(500, (int) ($_GET['page'] ?? 1)));
        $q = mb_substr(trim(strip_tags(input($_GET, 'q'))), 0, 80);
        $category = null;
        if ($categorySlug !== null) {
            $category = Content::category($categorySlug);
            if (!$category) {
                self::notFound();
                return;
            }
        }
        $result = Content::tutorials($page, self::PER_PAGE, (int) ($category['id'] ?? 0), $q);
        $pages = (int) ceil($result['total'] / self::PER_PAGE);
        if ($page > 1 && $page > $pages) {
            self::notFound();
            return;
        }

        $base = $category ? 'tutorials/category/' . rawurlencode((string) $category['slug']) : 'tutorials';
        $title = $category ? (string) $category['name'] : 'آموزش‌ها';
        $crumbs = [['خانه', abs_url('/')], ['آموزش‌ها', abs_url('tutorials')]];
        if ($category) {
            $crumbs[] = [$title, abs_url($base)];
        }

        self::send('pages/tutorials', [
            'context'    => 'tutorials',
            'category'   => $category,
            'categories' => Content::categories(),
            'items'      => $result['items'],
            'page'       => $page,
            'pages'      => $pages,
            'q'          => $q,
            'base'       => $base,
            'seo'        => [
                'title'       => Seo::title($title . ($page > 1 ? ' — صفحه ' . fa_num($page) : '')),
                'description' => $category ? (string) $category['description'] : 'آموزش‌های نصب، تنظیم و استفاده از پینگتو برای اتصال پایدارتر در بازی‌های آنلاین.',
                'canonical'   => abs_url($base) . ($page > 1 ? '?page=' . $page : ''),
                'noindex'     => $q !== '',
                'breadcrumbs' => $crumbs,
            ],
        ]);
    }

    public static function tutorial(string $slug): void
    {
        $t = Content::tutorial($slug);
        if (!$t) {
            self::notFound();
            return;
        }
        $link = abs_url('tutorials/' . rawurlencode((string) $t['slug']));
        $desc = (string) ($t['seo_description'] ?: ($t['excerpt'] ?: pt_excerpt((string) $t['content'], 30)));
        $crumbs = [['خانه', abs_url('/')], ['آموزش‌ها', abs_url('tutorials')]];
        if ($t['category_slug']) {
            $crumbs[] = [(string) $t['category_name'], abs_url('tutorials/category/' . rawurlencode((string) $t['category_slug']))];
        }
        $crumbs[] = [(string) $t['title'], $link];

        self::send('pages/tutorial', [
            'context' => 'tutorial',
            't'       => $t,
            'adj'     => Content::adjacentTutorials($t),
            'seo'     => [
                'title'       => Seo::title((string) ($t['seo_title'] ?: $t['title'])),
                'description' => $desc,
                'canonical'   => $link,
                'type'        => 'article',
                'image'       => upload_url((string) $t['cover'], true),
                'breadcrumbs' => $crumbs,
                'article'     => array_filter([
                    '@type'         => 'Article',
                    'headline'      => (string) $t['title'],
                    'description'   => Seo::clip($desc, 300),
                    'datePublished' => date('c', (int) strtotime((string) $t['published_at'])),
                    'dateModified'  => date('c', (int) strtotime((string) $t['updated_at'])),
                    'inLanguage'    => 'fa-IR',
                    'image'         => upload_url((string) $t['cover'], true),
                    'mainEntityOfPage' => $link,
                    'author'        => ['@id' => abs_url('/') . '#organization'],
                    'publisher'     => ['@id' => abs_url('/') . '#organization'],
                ]),
            ],
        ]);
    }

    public static function games(): void
    {
        self::send('pages/games', [
            'context' => 'games',
            'games'   => Content::games(),
            'seo'     => [
                'title'       => Seo::title('بازی‌های سازگار'),
                'description' => 'فهرست بازی‌های آنلاینی که پینگتو اتصال آن‌ها را پایدارتر می‌کند؛ کاهش جیتر و پکت لاست در ' . implode('، ', array_slice(array_column(Content::games(), 'name'), 0, 6)) . '.',
                'canonical'   => abs_url('games'),
                'breadcrumbs' => [['خانه', abs_url('/')], ['بازی‌های سازگار', abs_url('games')]],
            ],
        ]);
    }

    public static function game(string $slug): void
    {
        $g = Content::game($slug);
        if (!$g) {
            self::notFound();
            return;
        }
        $link = abs_url('games/' . rawurlencode((string) $g['slug']));
        self::send('pages/game', [
            'context' => 'game',
            'g'       => $g,
            'others'  => array_values(array_filter(Content::games(), static fn ($o) => (int) $o['id'] !== (int) $g['id'])),
            'seo'     => [
                'title'       => Seo::title((string) ($g['seo_title'] ?: $g['name'])),
                'description' => (string) ($g['seo_description'] ?: ($g['short_description'] ?: pt_excerpt((string) $g['description']))),
                'canonical'   => $link,
                'image'       => upload_url((string) $g['logo'], true),
                'software'    => true,
                'breadcrumbs' => [['خانه', abs_url('/')], ['بازی‌های سازگار', abs_url('games')], [(string) $g['name'], $link]],
            ],
        ]);
    }

    public static function page(string $slug): void
    {
        $p = Content::page($slug);
        if (!$p) {
            self::notFound();
            return;
        }
        $link = abs_url(rawurlencode((string) $p['slug']));
        self::send('pages/page', [
            'context' => 'page',
            'p'       => $p,
            'seo'     => [
                'title'       => Seo::title((string) ($p['seo_title'] ?: $p['title'])),
                'description' => (string) ($p['seo_description'] ?: pt_excerpt((string) $p['content'])),
                'canonical'   => $link,
                'breadcrumbs' => [['خانه', abs_url('/')], [(string) $p['title'], $link]],
            ],
        ]);
    }

    public static function notFound(): void
    {
        self::send('pages/404', [
            'context' => '404',
            'seo'     => ['title' => Seo::title('صفحه پیدا نشد'), 'noindex' => true, 'canonical' => abs_url('/')],
        ], 404);
    }

    /**
     * XML sitemap (sitemaps.org 0.9). Only public, published content:
     * drafts, scheduled (future) tutorials, inactive games, admin and
     * installer routes are never listed. Cached until the next admin save.
     */
    public static function sitemap(): void
    {
        header('Content-Type: application/xml; charset=utf-8');
        header('X-Robots-Tag: noindex');
        header('Cache-Control: public, max-age=3600');

        $cache = PT_STORAGE . '/cache/pages/sitemap.xml';
        if (is_file($cache) && filemtime($cache) > time() - 86400 && ($xml = @file_get_contents($cache)) !== false) {
            echo $xml;
            return;
        }
        $xml = self::buildSitemap();
        if (is_writable(dirname($cache))) {
            @file_put_contents($cache, $xml, LOCK_EX);
        }
        echo $xml;
    }

    private static function buildSitemap(): string
    {
        $now = date('Y-m-d H:i:s');
        $max = static function (string $table, string $where = '1=1', array $params = []): ?string {
            $v = DB::value('SELECT MAX(`updated_at`) FROM ' . DB::t($table) . ' WHERE ' . $where, $params);
            return $v ? (string) $v : null;
        };
        $latest = static fn (?string ...$dates): ?string => ($d = array_filter($dates)) ? max($d) : null;
        $published = "`status`='published' AND `published_at`<=?";

        $settingsAt = (string) Settings::get('settings_updated_at', '');
        $tutorialsAt = $max('tutorials', $published, [$now]);
        $releaseAt = $max('downloads');
        $gamesAt = $max('games', '`is_active`=1');
        $faqAt = $max('faq', '`is_active`=1');

        // [loc, lastmod, priority]
        $urls = [
            [abs_url('/'), $latest($settingsAt ?: null, $releaseAt, $gamesAt, $faqAt), '1.0'],
            [abs_url('download'), $latest($settingsAt ?: null, $releaseAt, $faqAt), '0.9'],
            [abs_url('tutorials'), $tutorialsAt, '0.8'],
            [abs_url('games'), $gamesAt, '0.7'],
        ];

        foreach (DB::all('SELECT c.`slug`, MAX(t.`updated_at`) AS `updated_at` FROM ' . DB::t('tutorial_categories') . ' c JOIN ' . DB::t('tutorials')
            . " t ON t.`category_id`=c.`id` AND t.`status`='published' AND t.`published_at`<=? GROUP BY c.`id`, c.`slug` ORDER BY c.`sort_order`", [$now]) as $r) {
            $urls[] = [abs_url('tutorials/category/' . rawurlencode((string) $r['slug'])), (string) $r['updated_at'], '0.5'];
        }
        foreach (DB::all('SELECT `slug`,`updated_at` FROM ' . DB::t('tutorials') . ' WHERE ' . $published . ' ORDER BY `published_at` DESC LIMIT 20000', [$now]) as $r) {
            $urls[] = [abs_url('tutorials/' . rawurlencode((string) $r['slug'])), (string) $r['updated_at'], '0.7'];
        }
        foreach (DB::all('SELECT `slug`,`updated_at` FROM ' . DB::t('games') . ' WHERE `is_active`=1 ORDER BY `sort_order`, `id`') as $r) {
            $urls[] = [abs_url('games/' . rawurlencode((string) $r['slug'])), (string) $r['updated_at'], '0.6'];
        }
        foreach (DB::all('SELECT `slug`,`updated_at` FROM ' . DB::t('pages') . " WHERE `status`='published' ORDER BY `sort_order`, `id`") as $r) {
            $urls[] = [abs_url(rawurlencode((string) $r['slug'])), (string) $r['updated_at'], '0.4'];
        }

        $noindex = (string) Settings::get('noindex_site', '0') === '1';
        $xml = '<?xml version="1.0" encoding="UTF-8"?>' . "\n" . '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' . "\n";
        foreach ($noindex ? [] : array_slice($urls, 0, 50000) as [$loc, $mod, $prio]) {
            $ts = $mod ? strtotime($mod) : false;
            $xml .= '  <url><loc>' . htmlspecialchars($loc, ENT_XML1 | ENT_QUOTES, 'UTF-8') . '</loc>'
                . ($ts ? '<lastmod>' . date('c', $ts) . '</lastmod>' : '')
                . '<priority>' . $prio . '</priority></url>' . "\n";
        }
        return $xml . '</urlset>' . "\n";
    }

    public static function robots(): void
    {
        header('Content-Type: text/plain; charset=utf-8');
        $base = pt_base_path();
        if ((string) Settings::get('noindex_site', '0') === '1') {
            echo "User-agent: *\nDisallow: /\n";
            return;
        }
        $out = "User-agent: *\n"
            . "Disallow: {$base}/admin/\n"
            . "Disallow: {$base}/install/\n"
            . "Disallow: {$base}/public/\n"
            . "Disallow: {$base}/tutorials?q=\n"
            . "Allow: {$base}/public/uploads/\n"
            . "Allow: {$base}/\n";
        $extra = trim((string) Settings::get('robots_extra', ''));
        if ($extra !== '') {
            $out .= "\n" . str_replace("\r", '', strip_tags($extra)) . "\n";
        }
        $out .= "\nSitemap: " . abs_url('sitemap.xml') . "\n";
        echo $out;
    }

    /** Web app manifest (install icon / theme color). */
    public static function manifest(): void
    {
        header('Content-Type: application/manifest+json; charset=utf-8');
        echo json_encode([
            'name'             => site_name(),
            'short_name'       => site_name(),
            'lang'             => 'fa',
            'dir'              => 'rtl',
            'start_url'        => url('/'),
            'display'          => 'browser',
            'background_color' => (string) opt('color_bg', '#050a18'),
            'theme_color'      => (string) opt('color_bg', '#050a18'),
            'icons'            => [['src' => url('assets/images/favicon.svg'), 'sizes' => 'any', 'type' => 'image/svg+xml']],
        ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    }
}
