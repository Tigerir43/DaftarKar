<?php
/**
 * Build script: minifies CSS/JS and creates dist/pingto-standalone.zip.
 * Usage: php tools/build.php
 */

declare(strict_types=1);

$root = dirname(__DIR__) . '/pingto-standalone';

function minify_css(string $css): string
{
    $css = (string) preg_replace('#/\*.*?\*/#s', '', $css);
    $css = (string) preg_replace('/\s+/', ' ', $css);
    $css = (string) preg_replace('/\s*([{};,>])\s*/', '$1', $css);
    $css = (string) preg_replace('/:\s+/', ':', $css);
    // Keep the space in selectors like ".a :hover" (only stripped after colons).
    $css = str_replace(';}', '}', $css);
    return trim($css) . "\n";
}

function minify_js(string $js): string
{
    $js = (string) preg_replace('#/\*.*?\*/#s', '', $js);
    $out = [];
    foreach (preg_split('/\R/', $js) as $line) {
        $t = trim($line);
        if ($t === '' || str_starts_with($t, '//')) {
            continue;
        }
        $out[] = $t;
    }
    return implode("\n", $out) . "\n";
}

// Guard: content blockers (EasyList: ##.ad-btn, ##.ad-card, ##.ad-main, …) hide
// elements whose class looks like an advert. Never ship such class names.
$bait = '/(?<![\w-])\.?(ad|ads|advert|advertisement|adsbox|sponsor|sponsored|banner-ad|ad-[\w-]+|ads-[\w-]+)(?![\w-])/';
$offenders = [];
$it = new RecursiveIteratorIterator(new RecursiveDirectoryIterator($root, FilesystemIterator::SKIP_DOTS));
foreach ($it as $f) {
    if (!preg_match('/\.(php|css|js)$/', $f->getFilename())) {
        continue;
    }
    $src = (string) file_get_contents($f->getPathname());
    // class="…" attributes and CSS/JS class selectors.
    preg_match_all('/class="([^"<]*)"|classList\.\w+\(\s*\'([^\']+)\'|(?:^|[\s,>+~}])\.([a-z][\w-]*)/m', $src, $m, PREG_SET_ORDER);
    foreach ($m as $hit) {
        foreach (preg_split('/\s+/', trim(($hit[1] ?? '') . ' ' . ($hit[2] ?? '') . ' ' . ($hit[3] ?? ''))) as $cls) {
            if ($cls !== '' && preg_match($bait, $cls)) {
                $offenders[substr($f->getPathname(), strlen($root) + 1) . ': ' . $cls] = true;
            }
        }
    }
}
if ($offenders) {
    fwrite(STDERR, "Ad-blocker bait class names found:\n  " . implode("\n  ", array_keys($offenders)) . "\n");
    exit(1);
}
echo "ad-blocker class guard: ok\n";

$css = file_get_contents("$root/assets/css/main.css");
file_put_contents("$root/assets/css/main.min.css", minify_css($css));
file_put_contents("$root/assets/js/main.min.js", minify_js(file_get_contents("$root/assets/js/main.js")));
printf("main.min.css %d → %d bytes\nmain.min.js %d bytes\n", strlen($css), filesize("$root/assets/css/main.min.css"), filesize("$root/assets/js/main.min.js"));

if (in_array('--zip', $argv, true)) {
    $dist = dirname(__DIR__) . '/dist';
    @mkdir($dist, 0755, true);
    $zipPath = "$dist/pingto-standalone.zip";
    @unlink($zipPath);
    $zip = new ZipArchive();
    $zip->open($zipPath, ZipArchive::CREATE);
    $it = new RecursiveIteratorIterator(new RecursiveDirectoryIterator($root, FilesystemIterator::SKIP_DOTS), RecursiveIteratorIterator::SELF_FIRST);
    $skip = '#^(config/config\.php|storage/install\.lock|storage/(cache|logs|backups|sessions)/(?!index\.html$|pages$|pages/index\.html$).+|public/uploads/(?!index\.html$|\.htaccess$).+|install/\.htaccess)$#';
    foreach ($it as $file) {
        $rel = str_replace('\\', '/', substr($file->getPathname(), strlen($root) + 1));
        if (preg_match($skip, $rel)) {
            continue;
        }
        // cPanel (suPHP / PHP-FPM) rejects group/world-writable files: 755 dirs, 644 files.
        if ($file->isDir()) {
            $zip->addEmptyDir($rel);
            $zip->setExternalAttributesName($rel . '/', ZipArchive::OPSYS_UNIX, (040755 & 0xFFFF) << 16);
        } else {
            $zip->addFile($file->getPathname(), $rel);
            $zip->setExternalAttributesName($rel, ZipArchive::OPSYS_UNIX, (0100644 & 0xFFFF) << 16);
        }
    }
    $zip->close();
    printf("%s: %d bytes\n", $zipPath, filesize($zipPath));
}
