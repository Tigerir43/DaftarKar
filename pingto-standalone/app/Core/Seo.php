<?php

declare(strict_types=1);

namespace App\Core;

use App\Models\Content;

/**
 * Meta tags, Open Graph / Twitter cards, canonical URLs and JSON-LD.
 */
final class Seo
{
    public static function title(string $title = ''): string
    {
        if ($title === '') {
            return (string) Settings::get('site_title', site_name());
        }
        $sep = trim((string) Settings::get('title_separator', '|')) ?: '|';
        return $title . ' ' . $sep . ' ' . site_name();
    }

    public static function clip(string $text, int $max = 160): string
    {
        $text = trim((string) preg_replace('/\s+/u', ' ', strip_tags($text)));
        return mb_strlen($text) > $max ? rtrim(mb_substr($text, 0, $max - 1)) . '…' : $text;
    }

    public static function logoUrl(): string
    {
        $logo = upload_url((string) Settings::get('logo', ''), true);
        return $logo !== '' ? $logo : abs_url('assets/images/logo-mark.svg');
    }

    /** Head markup for the current page. */
    public static function head(array $seo): string
    {
        $title = (string) ($seo['title'] ?? self::title());
        $desc = self::clip((string) ($seo['description'] ?? ''), 300);
        $canonical = (string) ($seo['canonical'] ?? abs_url('/'));
        $image = (string) ($seo['image'] ?? '');
        if ($image === '') {
            $image = upload_url((string) Settings::get('og_image', ''), true);
        }
        $noindex = !empty($seo['noindex']) || (string) Settings::get('noindex_site', '0') === '1';

        $h = '<title>' . e($title) . "</title>\n";
        if ($desc !== '') {
            $h .= '<meta name="description" content="' . e($desc) . "\">\n";
        }
        if (!empty($seo['keywords'])) {
            $h .= '<meta name="keywords" content="' . e((string) $seo['keywords']) . "\">\n";
        }
        $h .= '<meta name="robots" content="' . ($noindex ? 'noindex, nofollow' : 'index, follow, max-image-preview:large') . "\">\n";
        $h .= '<link rel="canonical" href="' . e($canonical) . "\">\n";

        $og = [
            'og:locale'      => 'fa_IR',
            'og:type'        => (string) ($seo['type'] ?? 'website'),
            'og:site_name'   => site_name(),
            'og:title'       => $title,
            'og:description' => $desc,
            'og:url'         => $canonical,
            'og:image'       => $image,
        ];
        foreach ($og as $p => $c) {
            if ($c !== '') {
                $h .= '<meta property="' . $p . '" content="' . e($c) . "\">\n";
            }
        }
        $h .= '<meta name="twitter:card" content="' . ($image !== '' ? 'summary_large_image' : 'summary') . "\">\n";
        $h .= '<meta name="twitter:title" content="' . e($title) . "\">\n";
        if ($desc !== '') {
            $h .= '<meta name="twitter:description" content="' . e($desc) . "\">\n";
        }
        if ($image !== '') {
            $h .= '<meta name="twitter:image" content="' . e($image) . "\">\n";
        }
        $tw = preg_replace('/[^A-Za-z0-9_]/', '', (string) Settings::get('twitter_site', ''));
        if ($tw) {
            $h .= '<meta name="twitter:site" content="@' . e($tw) . "\">\n";
        }
        foreach (['verify_google' => 'google-site-verification', 'verify_bing' => 'msvalidate.01'] as $key => $name) {
            $v = preg_replace('/[^A-Za-z0-9_\-]/', '', (string) Settings::get($key, ''));
            if ($v) {
                $h .= '<meta name="' . $name . '" content="' . e($v) . "\">\n";
            }
        }

        if ((string) Settings::get('schema_enable', '1') === '1') {
            $graph = self::graph($seo);
            if ($graph) {
                $h .= '<script type="application/ld+json">' . json_ld(['@context' => 'https://schema.org', '@graph' => $graph]) . "</script>\n";
            }
        }
        return $h;
    }

    public static function software(): array
    {
        $home = abs_url('/');
        $dl = Content::currentDownload();
        $features = array_values(array_filter(array_map(static fn ($f) => (string) ($f['title'] ?? ''), (array) Settings::get('features', []))));

        $node = [
            '@type'                  => 'SoftwareApplication',
            '@id'                    => $home . '#software',
            'name'                   => (string) Settings::get('schema_name', 'Pingto'),
            'alternateName'          => site_name(),
            'description'            => self::clip((string) (Settings::get('meta_description', '') ?: Settings::get('hero_text', '')), 300),
            'applicationCategory'    => (string) Settings::get('schema_category', 'GameApplication'),
            'applicationSubCategory' => 'Gaming network optimizer',
            'operatingSystem'        => (string) Settings::get('schema_os', 'Windows'),
            'inLanguage'             => 'fa',
            'availableLanguage'      => ['@type' => 'Language', 'name' => 'Persian', 'alternateName' => 'fa'],
            'url'                    => $home,
            'image'                  => self::logoUrl(),
            'featureList'            => implode('، ', $features),
            'publisher'              => ['@id' => $home . '#organization'],
            'author'                 => ['@type' => 'Organization', 'name' => 'Sora Digital', 'url' => 'https://soradigital.ir'],
        ];
        if ($dl) {
            if (preg_match('#^https?://#i', (string) $dl['download_url'])) {
                $node['downloadUrl'] = $dl['download_url'];
                $node['installUrl'] = abs_url('download');
            }
            $node['softwareVersion'] = (string) $dl['version'];
            if ($dl['file_size'] !== '') {
                $node['fileSize'] = (string) $dl['file_size'];
            }
            $node['datePublished'] = (string) $dl['release_date'];
        }
        $price = trim((string) Settings::get('schema_price', ''));
        if ($price !== '' && is_numeric($price)) {
            $node['offers'] = [
                '@type'         => 'Offer',
                'price'         => $price,
                'priceCurrency' => strtoupper((string) Settings::get('schema_currency', 'IRR')),
                'description'   => (string) Settings::get('schema_offer_desc', ''),
                'url'           => abs_url('download'),
                'availability'  => 'https://schema.org/InStock',
            ];
        }
        return array_filter($node, static fn ($v) => $v !== '' && $v !== []);
    }

    private static function graph(array $seo): array
    {
        $home = abs_url('/');
        $sameAs = array_values(array_filter(
            array_map(static fn ($s) => (string) ($s['url'] ?? ''), (array) Settings::get('socials', [])),
            static fn ($u) => (bool) preg_match('#^https?://#i', $u)
        ));

        $graph = [
            array_filter([
                '@type'  => 'Organization',
                '@id'    => $home . '#organization',
                'name'   => (string) Settings::get('org_name', site_name()),
                'url'    => $home,
                'logo'   => self::logoUrl(),
                'sameAs' => $sameAs,
            ]),
            [
                '@type'      => 'WebSite',
                '@id'        => $home . '#website',
                'name'       => site_name(),
                'url'        => $home,
                'inLanguage' => 'fa-IR',
                'publisher'  => ['@id' => $home . '#organization'],
            ],
        ];

        if (!empty($seo['software'])) {
            $graph[] = self::software();
        }

        if (!empty($seo['faqs'])) {
            $graph[] = [
                '@type'      => 'FAQPage',
                'mainEntity' => array_map(static fn ($f) => [
                    '@type'          => 'Question',
                    'name'           => (string) $f['question'],
                    'acceptedAnswer' => ['@type' => 'Answer', 'text' => trim(strip_tags((string) $f['answer']))],
                ], $seo['faqs']),
            ];
        }

        if (!empty($seo['article'])) {
            $graph[] = $seo['article'];
        }

        if (!empty($seo['breadcrumbs'])) {
            $items = [];
            foreach ($seo['breadcrumbs'] as $i => [$name, $link]) {
                $items[] = array_filter(['@type' => 'ListItem', 'position' => $i + 1, 'name' => $name, 'item' => $link]);
            }
            $graph[] = ['@type' => 'BreadcrumbList', 'itemListElement' => $items];
        }

        return $graph;
    }
}
