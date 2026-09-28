<?php
/**
 * Admin panel front controller (/admin/...).
 */

declare(strict_types=1);

use App\Controllers\Admin\Backup;
use App\Controllers\Admin\Crud;
use App\Controllers\Admin\Panel;
use App\Core\Auth;
use App\Core\Csrf;
use App\Core\Response;
use App\Core\Router;
use App\Core\Session;

require dirname(__DIR__) . '/app/bootstrap.php';

if (!pt_installed()) {
    header('Location: ' . url('install/'), true, 302);
    exit;
}

Response::securityHeaders(true);
\App\Core\Cache::ensureVersion();
Response::csp(true);
Session::start('PT_ADMIN');

$method = (string) ($_SERVER['REQUEST_METHOD'] ?? 'GET');
$path = Router::path('/admin');

// Every state-changing request needs a valid CSRF token.
if ($method === 'POST' && !Csrf::check()) {
    Panel::csrfFailed();
    exit;
}

$router = new Router();
$router->any('/login', [Panel::class, 'login']);

if ($path !== '/login') {
    if (!Auth::check()) {
        if ($path === '/upload-image') {
            http_response_code(401);
            exit;
        }
        Session::start('PT_ADMIN');
        Response::redirect(admin_url('login'));
    }

    $router->get('/', [Panel::class, 'dashboard']);
    $router->post('/logout', [Panel::class, 'logout']);

    // Settings pages (website, homepage, SEO, download page).
    $router->any('/settings/{slug}', [Panel::class, 'settings']);

    // Security.
    $router->any('/security', [Panel::class, 'security']);
    $router->post('/security/password', [Panel::class, 'changePassword']);
    $router->post('/security/admins', [Panel::class, 'addAdmin']);
    $router->post('/security/admins/{id}/toggle', [Panel::class, 'toggleAdmin']);
    $router->post('/security/admins/{id}/delete', [Panel::class, 'deleteAdmin']);
    $router->get('/logs', [Panel::class, 'logs']);
    $router->post('/cache/clear', [Panel::class, 'clearCache']);
    $router->post('/upload-image', [Panel::class, 'uploadImage']);

    // Backups.
    $router->get('/backup', [Backup::class, 'index']);
    $router->post('/backup/create', [Backup::class, 'create']);
    $router->get('/backup/download', [Backup::class, 'download']);
    $router->post('/backup/delete', [Backup::class, 'delete']);

    // CRUD: faq, tutorials, categories, games, downloads, pages.
    $router->get('/{entity}', [Crud::class, 'index']);
    $router->get('/{entity}/new', static fn (string $entity) => Crud::form($entity));
    $router->get('/{entity}/{id}/edit', static fn (string $entity, string $id) => Crud::form($entity, $id));
    $router->post('/{entity}/save', [Crud::class, 'save']);
    $router->post('/{entity}/sort', [Crud::class, 'sort']);
    $router->post('/{entity}/{id}/delete', [Crud::class, 'delete']);
}

if (!$router->dispatch($method, $path)) {
    Panel::notFound();
}
