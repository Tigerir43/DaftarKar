<?php
/**
 * Global helper functions (escaping, URLs, formatting, template tags).
 */

declare(strict_types=1);

use App\Core\Settings;

/* -------------------------------------------------------------------------
 * Config & environment
 * ---------------------------------------------------------------------- */

function pt_config(string $key, mixed $default = null): mixed
{
    $value = $GLOBALS['pt_config'] ?? [];
    foreach (explode('.', $key) as $part) {
        if (!is_array($value) || !array_key_exists($part, $value)) {
            return $default;
        }
        $value = $value[$part];
    }
    return $value;
}

function pt_is_https(): bool
{
    if (!empty($_SERVER['HTTPS']) && strtolower((string) $_SERVER['HTTPS']) !== 'off') {
        return true;
    }
    if ((int) ($_SERVER['SERVER_PORT'] ?? 0) === 443) {
        return true;
    }
    // Common on cPanel behind a proxy / CDN.
    return strtolower((string) ($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '')) === 'https';
}

/**
 * URL path of the site root without trailing slash ('' at the domain root).
 */
function pt_base_path(): string
{
    static $base = null;
    if ($base !== null) {
        return $base;
    }
    $url = (string) pt_config('app.url', '');
    if ($url !== '') {
        $base = rtrim((string) parse_url($url, PHP_URL_PATH), '/');
        return $base;
    }
    $dir = str_replace('\\', '/', dirname((string) ($_SERVER['SCRIPT_NAME'] ?? '/index.php')));
    $dir = (string) preg_replace('#/(admin|install|public)$#', '', rtrim($dir, '/'));
    $base = $dir === '/' || $dir === '.' ? '' : $dir;
    return $base;
}

/** Absolute site origin + base, e.g. https://pingto.ir */
function pt_site_url(): string
{
    $url = rtrim((string) pt_config('app.url', ''), '/');
    if ($url !== '') {
        // Installed over http, SSL enabled later: follow the secure scheme
        // (the host always comes from config, never from request headers).
        if (str_starts_with($url, 'http://') && pt_is_https()) {
            $url = 'https://' . substr($url, 7);
        }
        return $url;
    }
    $host = (string) preg_replace('/[^a-z0-9.\-:\[\]]/i', '', (string) ($_SERVER['HTTP_HOST'] ?? 'localhost'));
    return (pt_is_https() ? 'https' : 'http') . '://' . $host . pt_base_path();
}

/** Root-relative URL for an internal path. */
function url(string $path = '/'): string
{
    return pt_base_path() . '/' . ltrim($path, '/');
}

/** Absolute URL for an internal path (canonical, sitemap, OG). */
function abs_url(string $path = '/'): string
{
    return pt_site_url() . '/' . ltrim($path, '/');
}

function admin_url(string $path = ''): string
{
    return url('admin/' . ltrim($path, '/'));
}

/** Versioned static asset URL (cache-busting for 1-year cache headers). */
function asset(string $path): string
{
    $file = PT_ROOT . '/assets/' . ltrim($path, '/');
    $ver = is_file($file) ? substr(md5((string) filemtime($file)), 0, 8) : PT_VERSION;
    return url('assets/' . ltrim($path, '/')) . '?v=' . $ver;
}

/** Public URL of an uploaded file stored as "uploads/..." (empty when invalid). */
function upload_url(?string $rel, bool $absolute = false): string
{
    $rel = (string) $rel;
    if (!pt_valid_upload_path($rel)) {
        return '';
    }
    return $absolute ? abs_url('public/' . $rel) : url('public/' . $rel);
}

function pt_valid_upload_path(string $rel): bool
{
    return (bool) preg_match('#^uploads/\d{4}/\d{2}/[a-f0-9]{32}\.(webp|jpg|png|gif|ico)$#', $rel)
        && is_file(PT_ROOT . '/public/' . $rel);
}

/** String request parameter ('' when missing or not a string, e.g. ?q[]=x). */
function input(array $source, string $key): string
{
    $v = $source[$key] ?? '';
    return is_string($v) ? $v : '';
}

/* -------------------------------------------------------------------------
 * Escaping
 * ---------------------------------------------------------------------- */

function e(mixed $value): string
{
    return htmlspecialchars((string) $value, ENT_QUOTES | ENT_SUBSTITUTE | ENT_HTML5, 'UTF-8');
}

/** Escapes a URL for an attribute; unsafe schemes collapse to '#'. */
function e_url(string $url): string
{
    $url = trim($url);
    $clean = strtolower((string) preg_replace('/[\x00-\x20]+/', '', html_entity_decode($url, ENT_QUOTES | ENT_HTML5, 'UTF-8')));
    if (preg_match('/^[a-z][a-z0-9+.\-]*:/', $clean) && !preg_match('/^(https?|mailto|tel):/', $clean)) {
        return '#';
    }
    return e($url);
}

function json_ld(array $data): string
{
    return (string) json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT);
}

/* -------------------------------------------------------------------------
 * Settings shortcuts
 * ---------------------------------------------------------------------- */

function opt(string $key, mixed $fallback = ''): mixed
{
    return Settings::get($key, $fallback);
}

function opt_on(string $key): bool
{
    return (string) Settings::get($key, '0') === '1';
}

/* -------------------------------------------------------------------------
 * Formatting
 * ---------------------------------------------------------------------- */

/**
 * Parses "label|value" textarea lines.
 *
 * @return array<int, array{0:string,1:string}>
 */
function pt_lines(string $text): array
{
    $rows = [];
    foreach (preg_split('/\r\n|\r|\n/', $text) ?: [] as $line) {
        $line = trim($line);
        if ($line === '') {
            continue;
        }
        $parts = array_map('trim', explode('|', $line, 2));
        $rows[] = [$parts[0], $parts[1] ?? ''];
    }
    return $rows;
}

function fa_num(int|string $value): string
{
    return strtr((string) $value, ['0' => '۰', '1' => '۱', '2' => '۲', '3' => '۳', '4' => '۴', '5' => '۵', '6' => '۶', '7' => '۷', '8' => '۸', '9' => '۹']);
}

/**
 * Gregorian → Jalali (Solar Hijri).
 *
 * @return array{0:int,1:int,2:int}
 */
function pt_jalali(int $gy, int $gm, int $gd): array
{
    $gdm = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];
    $gy2 = $gm > 2 ? $gy + 1 : $gy;
    $days = 355666 + (365 * $gy) + intdiv($gy2 + 3, 4) - intdiv($gy2 + 99, 100) + intdiv($gy2 + 399, 400) + $gd + $gdm[$gm - 1];
    $jy = -1595 + (33 * intdiv($days, 12053));
    $days %= 12053;
    $jy += 4 * intdiv($days, 1461);
    $days %= 1461;
    if ($days > 365) {
        $jy += intdiv($days - 1, 365);
        $days = ($days - 1) % 365;
    }
    if ($days < 186) {
        $jm = 1 + intdiv($days, 31);
        $jd = 1 + ($days % 31);
    } else {
        $jm = 7 + intdiv($days - 186, 30);
        $jd = 1 + (($days - 186) % 30);
    }
    return [$jy, $jm, $jd];
}

/** Persian date string ("۵ مهر ۱۴۰۵") for a Y-m-d[ H:i:s] value. */
function fa_date(?string $date): string
{
    if (!$date || !preg_match('/^(\d{4})-(\d{2})-(\d{2})/', $date, $m)) {
        return '';
    }
    $months = ['فروردین', 'اردیبهشت', 'خرداد', 'تیر', 'مرداد', 'شهریور', 'مهر', 'آبان', 'آذر', 'دی', 'بهمن', 'اسفند'];
    [$y, $mo, $d] = pt_jalali((int) $m[1], (int) $m[2], (int) $m[3]);
    return fa_num($d) . ' ' . $months[$mo - 1] . ' ' . fa_num($y);
}

function pt_excerpt(string $html, int $words = 30): string
{
    $text = trim((string) preg_replace('/\s+/u', ' ', strip_tags(str_replace('<', ' <', $html))));
    $parts = explode(' ', $text);
    return count($parts) > $words ? implode(' ', array_slice($parts, 0, $words)) . '…' : $text;
}

function pt_slugify(string $text): string
{
    $text = mb_strtolower(trim($text));
    $text = str_replace(['‌', '_'], '-', $text);
    $text = (string) preg_replace('/[^\p{L}\p{N}\s-]+/u', '', $text);
    $text = (string) preg_replace('/[\s-]+/u', '-', $text);
    return mb_substr(trim($text, '-'), 0, 120);
}

/* -------------------------------------------------------------------------
 * Links
 * ---------------------------------------------------------------------- */

/**
 * Resolves admin-entered links. Tokens: {home}, {tutorials}, {download},
 * {games}. Anchors (#section) point to the home page from inner pages.
 */
function pt_link(string $link): string
{
    $link = trim($link);
    if ($link === '') {
        return '#';
    }
    $tokens = ['{home}' => url('/'), '#top' => url('/'), '{tutorials}' => url('tutorials'), '{download}' => url('download'), '{games}' => url('games')];
    if (isset($tokens[$link])) {
        return $tokens[$link];
    }
    $ctx = $GLOBALS['pt_view'] ?? '';
    if ($link === '#download' && $ctx !== 'home' && $ctx !== 'download') {
        return url('download');
    }
    if (str_starts_with($link, '#') && $link !== '#' && $ctx !== 'home' && !($ctx === 'download' && in_array($link, ['#faq', '#guide'], true))) {
        return url('/') . $link;
    }
    return $link;
}

/** Download URL of the current release (falls back to the download page). */
function pt_download_url(): string
{
    $current = \App\Models\Content::currentDownload();
    $url = (string) ($current['download_url'] ?? '');
    return $url !== '' ? $url : '#download';
}

/* -------------------------------------------------------------------------
 * Template tags
 * ---------------------------------------------------------------------- */

function reveal(int $delay = 0): string
{
    if (!opt_on('animations')) {
        return '';
    }
    return $delay > 0 ? sprintf(' data-reveal style="--pt-delay:%d"', $delay) : ' data-reveal';
}

function section_head(string $eyebrow, string $title, string $text = '', string $align = 'center', string $tag = 'h2'): void
{
    if ($eyebrow === '' && $title === '' && $text === '') {
        return;
    }
    $tag = in_array($tag, ['h1', 'h2', 'h3'], true) ? $tag : 'h2';
    echo '<header class="pt-section-head pt-section-head--' . e($align) . '"' . reveal() . '>';
    if ($eyebrow !== '') {
        echo '<span class="pt-eyebrow">' . e($eyebrow) . '</span>';
    }
    if ($title !== '') {
        echo '<' . $tag . ' class="pt-section-title">' . e($title) . '</' . $tag . '>';
    }
    if ($text !== '') {
        echo '<p class="pt-section-text">' . e($text) . '</p>';
    }
    echo '</header>';
}

function checklist(string $text, string $class = ''): void
{
    $rows = pt_lines($text);
    if (!$rows) {
        return;
    }
    echo '<ul class="pt-checklist ' . e($class) . '">';
    foreach ($rows as $row) {
        echo '<li>' . icon('check', 16) . '<span>' . e($row[0]) . '</span></li>';
    }
    echo '</ul>';
}

function icon_badge(string $icon, string $tone = 'blue', int $size = 24): void
{
    $tone = in_array($tone, ['blue', 'cyan', 'purple', 'green', 'orange', 'pink'], true) ? $tone : 'blue';
    echo '<span class="pt-icon-badge pt-tone--' . $tone . '">' . icon($icon ?: 'bolt', $size) . '</span>';
}

function download_attrs(string $link = ''): string
{
    $link = $link !== '' ? $link : pt_download_url();
    $attrs = ' href="' . e_url(pt_link($link)) . '"';
    if (!str_starts_with($link, '#') && !str_starts_with($link, '{') && opt_on('download_new_tab')) {
        $attrs .= ' target="_blank" rel="noopener"';
    }
    return $attrs;
}

function download_button(string $size = 'md', string $label = '', string $link = '', string $classes = ''): void
{
    $label = $label !== '' ? $label : (string) opt('download_label', 'دانلود پینگتو');
    printf(
        '<a class="pt-btn pt-btn--primary pt-btn--%1$s %2$s"%3$s data-track="download"><span>%4$s</span>%5$s</a>',
        e($size),
        e($classes),
        download_attrs($link),
        e($label),
        icon('download', $size === 'lg' ? 22 : 18)
    );
}

/** Image tag for an uploaded file with lazy loading and intrinsic size. */
function pt_img(?string $rel, string $alt = '', array $attr = []): string
{
    $src = upload_url($rel);
    if ($src === '') {
        return '';
    }
    $attr += ['loading' => 'lazy', 'decoding' => 'async'];
    if ($attr['loading'] === 'eager') {
        unset($attr['loading']);
        $attr['fetchpriority'] = 'high';
    }
    $size = @getimagesize(PT_ROOT . '/public/' . $rel);
    if ($size && !isset($attr['width'])) {
        $attr['width'] = (string) $size[0];
        $attr['height'] = (string) $size[1];
    }
    $html = '<img src="' . e($src) . '" alt="' . e($alt) . '"';
    foreach ($attr as $k => $v) {
        $html .= ' ' . preg_replace('/[^a-z\-]/', '', (string) $k) . '="' . e($v) . '"';
    }
    return $html . '>';
}

/** The site name — single source of truth (Settings › site_name). */
function site_name(): string
{
    $name = trim((string) opt('site_name', ''));
    return $name !== '' ? $name : 'پینگتو';
}

/** Text next to the logo mark: optional override, otherwise the site name. */
function logo_text(): string
{
    $text = trim((string) opt('logo_text', ''));
    return $text !== '' ? $text : site_name();
}

/** Homepage <title>: optional custom title ({site_name} allowed), else "name | tagline". */
function home_title(): string
{
    $custom = trim((string) opt('site_title', ''));
    if ($custom !== '') {
        return str_replace('{site_name}', site_name(), $custom);
    }
    $tagline = trim((string) opt('site_tagline', ''));
    $sep = trim((string) opt('title_separator', '|')) ?: '|';
    return $tagline !== '' ? site_name() . ' ' . $sep . ' ' . $tagline : site_name();
}

function pt_logo(string $context = 'header'): void
{
    $name = site_name();
    echo '<a class="pt-logo pt-logo--' . e($context) . '" href="' . e(url('/')) . '" rel="home" aria-label="' . e($name) . '">';
    $logo = (string) opt('logo', '');
    if ($logo !== '' && upload_url($logo) !== '') {
        echo pt_img($logo, $name, ['class' => 'pt-logo__img', 'loading' => $context === 'header' ? 'eager' : 'lazy']);
    } else {
        echo logo_mark($context === 'header' ? 40 : 44);
        echo '<span class="pt-logo__text">' . e(logo_text()) . '</span>';
    }
    echo '</a>';
}

function social_choices(): array
{
    return [
        'telegram' => 'تلگرام', 'instagram' => 'اینستاگرام', 'x' => 'ایکس (توییتر)', 'youtube' => 'یوتیوب',
        'aparat' => 'آپارات', 'discord' => 'دیسکورد', 'linkedin' => 'لینکدین', 'whatsapp' => 'واتساپ', 'email' => 'ایمیل',
    ];
}

function social_links(string $class = 'pt-social'): void
{
    $items = array_filter((array) opt('socials', []), static fn ($i) => !empty($i['url']));
    if (!$items) {
        return;
    }
    $names = social_choices();
    echo '<ul class="' . e($class) . '">';
    foreach ($items as $item) {
        $network = (string) ($item['network'] ?? 'telegram');
        $link = $network === 'email' && filter_var($item['url'], FILTER_VALIDATE_EMAIL) ? 'mailto:' . $item['url'] : (string) $item['url'];
        printf(
            '<li><a href="%1$s" target="_blank" rel="noopener" aria-label="%2$s">%3$s</a></li>',
            e_url($link),
            e($names[$network] ?? $network),
            icon($network, 20)
        );
    }
    echo '</ul>';
}

function pt_copyright(): string
{
    [$jy] = pt_jalali((int) date('Y'), (int) date('n'), (int) date('j'));
    return strtr((string) opt('copyright', ''), ['{year}' => date('Y'), '{jyear}' => fa_num($jy)]);
}

function pt_has_contact(): bool
{
    foreach (['contact_email', 'contact_phone', 'contact_telegram'] as $key) {
        if (trim((string) opt($key, '')) !== '') {
            return true;
        }
    }
    return false;
}

/**
 * Inner page banner with breadcrumb.
 *
 * @param array{0:string,1:string}|array{} $parent
 */
function page_banner(string $title, string $subtitle = '', array $parent = []): void
{
    ?>
    <section class="pt-page-banner">
        <div class="pt-container">
            <nav class="pt-breadcrumb" aria-label="مسیر راهنما">
                <a href="<?= e(url('/')) ?>">خانه</a>
                <span aria-hidden="true">/</span>
                <?php if (count($parent) === 2) : ?>
                    <a href="<?= e($parent[1]) ?>"><?= e($parent[0]) ?></a>
                    <span aria-hidden="true">/</span>
                <?php endif; ?>
                <span aria-current="page"><?= e($title) ?></span>
            </nav>
            <h1 class="pt-page-banner__title"><?= e($title) ?></h1>
            <?php if ($subtitle !== '') : ?>
                <div class="pt-page-banner__text"><p><?= e($subtitle) ?></p></div>
            <?php endif; ?>
        </div>
    </section>
    <?php
}

/** Renders a partial from app/Views with isolated scope. */
function partial(string $name, array $vars = []): void
{
    \App\Core\View::partial($name, $vars);
}
