<?php

declare(strict_types=1);

namespace App\Core;

/**
 * Plain-PHP templates. Templates never see request data directly: everything
 * they print goes through e() / e_url() or trusted internal helpers.
 */
final class View
{
    public static function render(string $template, array $data = [], ?string $layout = 'layouts/site'): string
    {
        $content = self::capture($template, $data);
        if ($layout === null) {
            return $content;
        }
        return self::capture($layout, $data + ['content' => $content]);
    }

    public static function partial(string $name, array $vars = []): void
    {
        echo self::capture($name, $vars);
    }

    private static function capture(string $template, array $vars): string
    {
        if (!preg_match('#^[a-z0-9/_-]+$#', $template)) {
            throw new \RuntimeException('Invalid template name.');
        }
        $file = PT_APP . '/Views/' . $template . '.php';
        if (!is_file($file)) {
            throw new \RuntimeException('Template not found: ' . $template);
        }
        ob_start();
        try {
            (static function (string $__file, array $__vars): void {
                extract($__vars, EXTR_SKIP);
                require $__file;
            })($file, $vars);
        } catch (\Throwable $e) {
            ob_end_clean();
            throw $e;
        }
        return (string) ob_get_clean();
    }
}
