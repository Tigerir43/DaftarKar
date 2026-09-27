<?php

declare(strict_types=1);

namespace App\Core;

use DOMDocument;
use DOMElement;
use DOMNode;

/**
 * Whitelist-based HTML sanitizer built on DOMDocument (no external
 * libraries). Unknown elements are unwrapped, dangerous elements are removed
 * with their content, every attribute is whitelisted and URLs are checked.
 */
final class Sanitizer
{
    /** Elements removed together with their content. */
    private const DROP = ['script', 'style', 'object', 'embed', 'applet', 'svg', 'math', 'template', 'noscript', 'form', 'input', 'button', 'select', 'textarea', 'link', 'meta', 'base', 'frame', 'frameset', 'head', 'title', 'xml'];

    private const URL_ATTRS = ['href', 'src'];

    /** Safe CSS properties inside style="" (values are further restricted). */
    private const CSS_PROPS = ['cursor', 'width', 'height', 'max-width', 'max-height', 'margin', 'padding', 'border', 'border-radius', 'display', 'text-align', 'vertical-align', 'color', 'background-color', 'float'];

    public static function text(mixed $value, int $max = 500): string
    {
        if (!is_scalar($value)) {
            return '';
        }
        $v = strip_tags((string) $value);
        $v = (string) preg_replace('/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/u', '', $v);
        $v = trim((string) preg_replace('/\s+/u', ' ', $v));
        return mb_substr($v, 0, $max);
    }

    public static function multiline(mixed $value, int $max = 5000): string
    {
        if (!is_scalar($value)) {
            return '';
        }
        $v = strip_tags((string) $value);
        $v = str_replace(["\r\n", "\r"], "\n", $v);
        $v = (string) preg_replace('/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/u', '', $v);
        return mb_substr(trim($v), 0, $max);
    }

    /**
     * Link fields: internal tokens, anchors, root-relative paths or http(s)/mailto/tel.
     */
    public static function link(mixed $value): string
    {
        $v = trim(self::text($value, 1000));
        if ($v === '') {
            return '';
        }
        if (preg_match('/^\{(home|tutorials|download|games)\}$/', $v) || preg_match('/^#[\w\-]*$/u', $v)) {
            return $v;
        }
        if (str_starts_with($v, '/') && !str_starts_with($v, '//')) {
            return $v;
        }
        if (preg_match('#^(https?://|mailto:|tel:)#i', $v) && (!preg_match('#^https?://#i', $v) || filter_var(self::asciiUrl($v), FILTER_VALIDATE_URL))) {
            return $v;
        }
        return '';
    }

    private static function asciiUrl(string $url): string
    {
        // FILTER_VALIDATE_URL rejects non-ASCII paths; encode them for validation only.
        return (string) preg_replace_callback('/[^\x20-\x7E]+/', static fn ($m) => rawurlencode($m[0]), $url);
    }

    /* ------------------------------------------------------------------ */

    /** Rich text (tutorials, pages, FAQ answers). */
    public static function richText(string $html): string
    {
        return self::clean($html, [
            'p' => ['class'], 'br' => [], 'strong' => [], 'b' => [], 'em' => [], 'i' => [], 'u' => [], 's' => [], 'mark' => [], 'small' => [], 'sub' => [], 'sup' => [],
            'h2' => ['id'], 'h3' => ['id'], 'h4' => ['id'], 'ul' => [], 'ol' => ['start'], 'li' => [],
            'a' => ['href', 'title', 'target', 'rel'], 'img' => ['src', 'alt', 'width', 'height', 'loading', 'title'],
            'blockquote' => [], 'code' => [], 'pre' => [], 'hr' => [], 'figure' => [], 'figcaption' => [],
            'table' => [], 'thead' => [], 'tbody' => [], 'tr' => [], 'th' => ['colspan', 'rowspan'], 'td' => ['colspan', 'rowspan'],
            'span' => ['class'], 'div' => ['class'], 'kbd' => [],
            'iframe' => ['src', 'width', 'height', 'title', 'allowfullscreen', 'loading'],
        ], self::hosts('embed_hosts', 'aparat.com,youtube.com,youtube-nocookie.com'), false);
    }

    /**
     * Trust badges (Enamad, Samandehi, …): <a>, <img>, <iframe> formats.
     * No scripts, no event handlers, https-only resources, iframes limited to
     * the configured badge hosts and sandboxed.
     */
    public static function badge(string $html): string
    {
        return self::clean($html, [
            'a'      => ['href', 'target', 'rel', 'referrerpolicy', 'title', 'id', 'class'],
            'img'    => ['src', 'alt', 'width', 'height', 'style', 'id', 'class', 'code', 'referrerpolicy', 'loading'],
            'div'    => ['class', 'id', 'style'],
            'span'   => ['class', 'id', 'style'],
            'iframe' => ['src', 'width', 'height', 'title', 'name', 'id', 'class', 'style', 'loading', 'referrerpolicy', 'frameborder', 'scrolling'],
        ], self::hosts('badge_hosts', 'enamad.ir,samandehi.ir,ecunion.ir,zarinpal.com'), true);
    }

    /** @return string[] */
    private static function hosts(string $key, string $default): array
    {
        $raw = (string) Settings::get($key, $default);
        $hosts = array_filter(array_map(static fn ($h) => strtolower(trim($h)), preg_split('/[\s,]+/', $raw) ?: []));
        return array_values(array_filter($hosts, static fn ($h) => (bool) preg_match('/^[a-z0-9.-]+\.[a-z]{2,}$/', $h)));
    }

    private static function hostAllowed(string $url, array $hosts): bool
    {
        $host = strtolower((string) parse_url($url, PHP_URL_HOST));
        if ($host === '') {
            return false;
        }
        foreach ($hosts as $allowed) {
            if ($host === $allowed || str_ends_with($host, '.' . $allowed)) {
                return true;
            }
        }
        return false;
    }

    /**
     * @param array<string, string[]> $allowed   element => allowed attributes
     * @param string[]                $frameHosts hosts allowed for iframe src
     */
    private static function clean(string $html, array $allowed, array $frameHosts, bool $httpsOnly): string
    {
        $html = trim($html);
        if ($html === '') {
            return '';
        }
        if (!class_exists(DOMDocument::class)) {
            // Without the DOM extension fall back to plain text (never raw HTML).
            return e(strip_tags($html));
        }

        $doc = new DOMDocument('1.0', 'UTF-8');
        $prev = libxml_use_internal_errors(true);
        $doc->loadHTML('<?xml encoding="UTF-8"><div id="pt-sanitize-root">' . $html . '</div>', LIBXML_HTML_NOIMPLIED | LIBXML_HTML_NODEFDTD | LIBXML_NONET | LIBXML_NOERROR);
        libxml_clear_errors();
        libxml_use_internal_errors($prev);

        $root = null;
        foreach ($doc->childNodes as $n) {
            if ($n instanceof DOMElement && $n->getAttribute('id') === 'pt-sanitize-root') {
                $root = $n;
                break;
            }
        }
        if (!$root) {
            return '';
        }

        self::walk($root, $allowed, $frameHosts, $httpsOnly);

        $out = '';
        foreach ($root->childNodes as $child) {
            $out .= $doc->saveHTML($child);
        }
        return trim($out);
    }

    private static function walk(DOMNode $node, array $allowed, array $frameHosts, bool $httpsOnly): void
    {
        // Iterate over a static copy because we mutate the tree.
        foreach (iterator_to_array($node->childNodes) as $child) {
            if ($child->nodeType === XML_COMMENT_NODE || $child->nodeType === XML_PI_NODE || $child->nodeType === XML_CDATA_SECTION_NODE) {
                $node->removeChild($child);
                continue;
            }
            if (!$child instanceof DOMElement) {
                continue;
            }

            $tag = strtolower($child->nodeName);

            if (in_array($tag, self::DROP, true) || ($tag === 'iframe' && !isset($allowed['iframe']))) {
                $node->removeChild($child);
                continue;
            }

            if (!isset($allowed[$tag])) {
                // Unknown element: keep its (sanitized) content only.
                self::walk($child, $allowed, $frameHosts, $httpsOnly);
                while ($child->firstChild) {
                    $node->insertBefore($child->firstChild, $child);
                }
                $node->removeChild($child);
                continue;
            }

            foreach (iterator_to_array($child->attributes ?? []) as $attr) {
                $name = strtolower($attr->nodeName);
                $value = trim($attr->nodeValue ?? '');

                if (!in_array($name, $allowed[$tag], true)) {
                    $child->removeAttribute($attr->nodeName);
                    continue;
                }

                if (in_array($name, self::URL_ATTRS, true)) {
                    $safe = self::safeUrl($value, $httpsOnly, $tag === 'img' || $tag === 'iframe');
                    if ($safe === null) {
                        $child->removeAttribute($attr->nodeName);
                    } else {
                        $child->setAttribute($name, $safe);
                    }
                    continue;
                }

                $clean = match ($name) {
                    'style'          => self::style($value),
                    'target'         => in_array($value, ['_blank', '_self'], true) ? $value : null,
                    'referrerpolicy' => in_array($value, ['origin', 'no-referrer', 'strict-origin', 'strict-origin-when-cross-origin', 'origin-when-cross-origin', 'no-referrer-when-downgrade'], true) ? $value : null,
                    'loading'        => in_array($value, ['lazy', 'eager'], true) ? $value : null,
                    'width', 'height', 'colspan', 'rowspan', 'start', 'frameborder' => preg_match('/^\d{1,4}%?$/', $value) ? $value : null,
                    'scrolling'      => in_array($value, ['no', 'yes', 'auto'], true) ? $value : null,
                    'allowfullscreen' => '',
                    'id', 'class', 'code', 'name' => preg_match('/^[\w\- ]{1,120}$/u', $value) ? $value : null,
                    default          => mb_substr($value, 0, 300),
                };
                if ($clean === null || $clean === '' && $name !== 'allowfullscreen') {
                    $child->removeAttribute($attr->nodeName);
                } else {
                    $child->setAttribute($name, $clean);
                }
            }

            if ($tag === 'a') {
                if ($child->getAttribute('target') === '_blank') {
                    // noopener (not noreferrer): Enamad verifies the referring origin.
                    $rel = array_unique(array_merge(preg_split('/\s+/', strtolower($child->getAttribute('rel'))) ?: [], ['noopener']));
                    $rel = array_intersect($rel, ['noopener', 'noreferrer', 'nofollow', 'ugc', 'sponsored']);
                    $child->setAttribute('rel', implode(' ', $rel));
                } elseif ($child->hasAttribute('rel')) {
                    $rel = array_intersect(preg_split('/\s+/', strtolower($child->getAttribute('rel'))) ?: [], ['noopener', 'noreferrer', 'nofollow', 'ugc', 'sponsored']);
                    $child->setAttribute('rel', implode(' ', $rel));
                }
            }

            if ($tag === 'img' && !$child->hasAttribute('src')) {
                $node->removeChild($child);
                continue;
            }

            if ($tag === 'iframe') {
                $src = $child->getAttribute('src');
                if ($src === '' || !str_starts_with(strtolower($src), 'https://') || !self::hostAllowed($src, $frameHosts)) {
                    $node->removeChild($child);
                    continue;
                }
                $child->setAttribute('sandbox', 'allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-presentation');
                $child->setAttribute('loading', 'lazy');
                // An iframe never needs child content.
                while ($child->firstChild) {
                    $child->removeChild($child->firstChild);
                }
                continue;
            }

            self::walk($child, $allowed, $frameHosts, $httpsOnly);
        }
    }

    private static function safeUrl(string $url, bool $httpsOnly, bool $resource): ?string
    {
        $decoded = html_entity_decode($url, ENT_QUOTES | ENT_HTML5, 'UTF-8');
        $probe = strtolower((string) preg_replace('/[\x00-\x20\x7F]+/', '', $decoded));
        if ($probe === '') {
            return null;
        }
        if (preg_match('/^[a-z][a-z0-9+.\-]*:/', $probe)) {
            $ok = $resource || $httpsOnly
                ? (str_starts_with($probe, 'https:') || (!$httpsOnly && str_starts_with($probe, 'http:')))
                : (bool) preg_match('/^(https?|mailto|tel):/', $probe);
            return $ok ? $decoded : null;
        }
        if (str_starts_with($probe, '//')) {
            return $httpsOnly ? 'https:' . $decoded : $decoded;
        }
        if ($httpsOnly) {
            return null;
        }
        // Relative URLs (/path, #anchor, path).
        return $decoded;
    }

    private static function style(string $css): ?string
    {
        $out = [];
        foreach (explode(';', $css) as $decl) {
            if (!str_contains($decl, ':')) {
                continue;
            }
            [$prop, $val] = array_map('trim', explode(':', $decl, 2));
            $prop = strtolower($prop);
            if (!in_array($prop, self::CSS_PROPS, true)) {
                continue;
            }
            if (!preg_match('/^[#a-z0-9.,%\s\-()]{1,80}$/i', $val) || preg_match('/(url|expression|image|var|attr)\s*\(|javascript|behavior|@import|\\\\/i', $val)) {
                continue;
            }
            $out[] = $prop . ':' . $val;
        }
        return $out ? implode(';', $out) : null;
    }
}
