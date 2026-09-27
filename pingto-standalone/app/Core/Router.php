<?php

declare(strict_types=1);

namespace App\Core;

/**
 * Minimal router. Patterns use {name} placeholders that match one path
 * segment; values are URL-decoded before being passed to the handler.
 */
final class Router
{
    /** @var array<int, array{0:string,1:string,2:callable}> */
    private array $routes = [];

    public function get(string $pattern, callable $handler): void
    {
        $this->routes[] = ['GET', $pattern, $handler];
    }

    public function post(string $pattern, callable $handler): void
    {
        $this->routes[] = ['POST', $pattern, $handler];
    }

    public function any(string $pattern, callable $handler): void
    {
        $this->routes[] = ['ANY', $pattern, $handler];
    }

    /**
     * @return bool Whether a route matched.
     */
    public function dispatch(string $method, string $path): bool
    {
        $method = $method === 'HEAD' ? 'GET' : $method;
        $allowed = false;

        foreach ($this->routes as [$verb, $pattern, $handler]) {
            $regex = '#^' . preg_replace('#\\\\\{([a-z_]+)\\\\\}#', '(?P<$1>[^/]+)', preg_quote($pattern, '#')) . '$#u';
            if (!preg_match($regex, $path, $m)) {
                continue;
            }
            if ($verb !== 'ANY' && $verb !== $method) {
                $allowed = true;
                continue;
            }
            $params = [];
            foreach ($m as $k => $v) {
                if (is_string($k)) {
                    $params[$k] = rawurldecode($v);
                }
            }
            $handler(...$params);
            return true;
        }

        if ($allowed) {
            http_response_code(405);
            echo 'Method Not Allowed';
            return true;
        }
        return false;
    }

    /**
     * Request path relative to the application base, without query string.
     */
    public static function path(string $base = ''): string
    {
        $uri = (string) parse_url((string) ($_SERVER['REQUEST_URI'] ?? '/'), PHP_URL_PATH);
        $prefix = rtrim(pt_base_path() . $base, '/');
        if ($prefix !== '' && str_starts_with($uri, $prefix)) {
            $uri = substr($uri, strlen($prefix));
        }
        $uri = '/' . trim($uri, '/');
        return $uri === '/index.php' ? '/' : $uri;
    }
}
