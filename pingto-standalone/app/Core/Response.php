<?php

declare(strict_types=1);

namespace App\Core;

/**
 * HTTP response helpers: security headers, CSP, redirects, errors.
 */
final class Response
{
    /** Hash of the tiny inline "JS enabled" flag script in <head>. */
    public const JS_FLAG = "(function(d){d.classList.add('pt-js');setTimeout(function(){if(!window.pingtoReady){d.classList.add('pt-reveal-all');}},3000);})(document.documentElement);";

    /** @var string[] extra CSP script hashes collected while rendering */
    private static array $scriptHashes = [];

    public static function addInlineScript(string $code): void
    {
        self::$scriptHashes[] = "'sha256-" . base64_encode(hash('sha256', $code, true)) . "'";
    }

    public static function securityHeaders(bool $admin = false): void
    {
        if (headers_sent()) {
            return;
        }
        header_remove('X-Powered-By');
        header('X-Content-Type-Options: nosniff');
        header('X-Frame-Options: ' . ($admin ? 'DENY' : 'SAMEORIGIN'));
        header('Referrer-Policy: strict-origin-when-cross-origin');
        header('Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()');
        header('Cross-Origin-Opener-Policy: same-origin');
        header('X-Permitted-Cross-Domain-Policies: none');

        if (pt_is_https() && (string) Settings::get('hsts', '0') === '1') {
            header('Strict-Transport-Security: max-age=31536000; includeSubDomains');
        }

        if ($admin) {
            header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');
            header('Pragma: no-cache');
            header('X-Robots-Tag: noindex, nofollow');
        }
    }

    /**
     * Content-Security-Policy. Hash-based (not nonce-based) so that cached
     * pages stay valid.
     */
    public static function csp(bool $admin = false): void
    {
        if (headers_sent() || (!$admin && (string) Settings::get('csp_enable', '1') !== '1')) {
            return;
        }

        $extraScripts = self::hostList((string) Settings::get('csp_script_hosts', ''));
        $frames = self::hostList((string) Settings::get('badge_hosts', 'enamad.ir,samandehi.ir,ecunion.ir,zarinpal.com'), true);
        $frames = array_merge($frames, self::hostList((string) Settings::get('embed_hosts', 'aparat.com,youtube.com,youtube-nocookie.com'), true));

        if (!$admin) {
            // Inline scripts from the admin "custom code" fields are allowed by hash.
            foreach (['header_code', 'footer_code'] as $key) {
                if (preg_match_all('#<script\b(?![^>]*\bsrc\s*=)[^>]*>(.*?)</script>#is', (string) Settings::get($key, ''), $m)) {
                    foreach ($m[1] as $code) {
                        self::addInlineScript($code);
                    }
                }
            }
        }

        $scripts = array_merge(["'self'", "'sha256-" . base64_encode(hash('sha256', self::JS_FLAG, true)) . "'"], array_unique(self::$scriptHashes), $admin ? [] : $extraScripts);

        $policy = [
            "default-src 'self'",
            'script-src ' . implode(' ', $scripts),
            "style-src 'self' 'unsafe-inline'",
            "img-src 'self' data: https:" . ($admin ? ' blob:' : ''),
            "font-src 'self' data:" . ($admin ? '' : ' https:'),
            "connect-src 'self'" . ($admin ? '' : ' ' . implode(' ', $extraScripts)),
            'frame-src ' . ($admin ? "'none'" : ($frames ? implode(' ', array_unique($frames)) : "'none'")),
            "object-src 'none'",
            "base-uri 'self'",
            "form-action 'self'",
            "frame-ancestors " . ($admin ? "'none'" : "'self'"),
        ];
        if (pt_is_https()) {
            $policy[] = 'upgrade-insecure-requests';
        }
        header('Content-Security-Policy: ' . implode('; ', $policy));
    }

    /** @return string[] */
    private static function hostList(string $raw, bool $withSubdomains = false): array
    {
        $out = [];
        foreach (preg_split('/[\s,]+/', $raw) ?: [] as $h) {
            $h = strtolower(trim($h));
            $h = (string) preg_replace('#^https?://#', '', rtrim($h, '/'));
            if (preg_match('/^(\*\.)?[a-z0-9.-]+\.[a-z]{2,}$/', $h)) {
                $out[] = 'https://' . $h;
                if ($withSubdomains && !str_starts_with($h, '*.')) {
                    $out[] = 'https://*.' . $h;
                }
            }
        }
        return $out;
    }

    public static function redirect(string $to, int $code = 302): never
    {
        // Only same-site relative targets.
        if (!str_starts_with($to, '/') || preg_match('#^/[/\\\\]#', $to) || preg_match('/[\x00-\x1F]/', $to)) {
            $to = url('/');
        }
        header('Location: ' . $to, true, $code);
        exit;
    }
}
