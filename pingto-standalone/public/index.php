<?php
/**
 * Public front controller. All website requests are routed here by the
 * root .htaccess (via /index.php).
 */

declare(strict_types=1);

use App\Controllers\Site;
use App\Core\Cache;
use App\Core\Response;
use App\Core\Router;

require dirname(__DIR__) . '/app/bootstrap.php';

if (!pt_installed()) {
    header('Location: ' . url('install/'), true, 302);
    exit;
}

Response::securityHeaders();
Cache::ensureVersion();

$path = Router::path();

// Canonicalise trailing slashes and /index.php (except the root itself).
$rawPath = (string) parse_url((string) ($_SERVER['REQUEST_URI'] ?? '/'), PHP_URL_PATH);
if ($path !== '/' && str_ends_with($rawPath, '/')) {
    $qs = (string) ($_SERVER['QUERY_STRING'] ?? '');
    Response::redirect(url(ltrim($path, '/')) . ($qs !== '' ? '?' . $qs : ''), 301);
}

// Serve from the page cache when possible (no DB connection needed).
if (Cache::enabled() && ($cached = Cache::get($path)) !== null) {
    header('Content-Type: text/html; charset=utf-8');
    header('X-Cache: HIT');
    Response::csp();
    header('Cache-Control: public, max-age=0, must-revalidate');
    echo $cached;
    exit;
}

$router = new Router();
$router->get('/', [Site::class, 'home']);
$router->get('/download', [Site::class, 'download']);
$router->get('/tutorials', static fn () => Site::tutorials());
$router->get('/tutorials/category/{slug}', static fn (string $slug) => Site::tutorials($slug));
$router->get('/tutorials/{slug}', [Site::class, 'tutorial']);
$router->get('/games', [Site::class, 'games']);
$router->get('/games/{slug}', [Site::class, 'game']);
$router->get('/sitemap.xml', [Site::class, 'sitemap']);
$router->get('/robots.txt', [Site::class, 'robots']);
$router->get('/site.webmanifest', [Site::class, 'manifest']);
$router->get('/{slug}', [Site::class, 'page']);

if (!$router->dispatch((string) ($_SERVER['REQUEST_METHOD'] ?? 'GET'), $path)) {
    Site::notFound();
}
