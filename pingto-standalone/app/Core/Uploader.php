<?php

declare(strict_types=1);

namespace App\Core;

use RuntimeException;

/**
 * Image upload handling:
 *  - PHP upload error / is_uploaded_file() checks
 *  - size + pixel limits
 *  - MIME detection with finfo (never trusts the browser or file name)
 *  - getimagesize() structural validation
 *  - re-encoding through GD (strips any appended payload / metadata) with
 *    optional WebP conversion and down-scaling
 *  - random file names, extension derived from the detected MIME type
 *  - stored in public/uploads, where PHP execution is disabled (.htaccess)
 */
final class Uploader
{
    private const MIME = [
        'image/jpeg'               => 'jpg',
        'image/png'                => 'png',
        'image/webp'               => 'webp',
        'image/gif'                => 'gif',
        'image/x-icon'             => 'ico',
        'image/vnd.microsoft.icon' => 'ico',
    ];

    /**
     * @param array $file  Entry from $_FILES.
     * @param array $opts  ['ico' => bool, 'max_dim' => int]
     * @return string Relative path "uploads/Y/m/<hash>.<ext>".
     */
    public static function image(array $file, array $opts = []): string
    {
        $maxBytes = max(1, (int) Settings::get('upload_max_kb', 2048)) * 1024;
        $maxDim = (int) ($opts['max_dim'] ?? 2400);

        if (!isset($file['error']) || is_array($file['error'])) {
            throw new RuntimeException('درخواست بارگذاری نامعتبر است.');
        }
        if ($file['error'] !== UPLOAD_ERR_OK) {
            throw new RuntimeException(match ($file['error']) {
                UPLOAD_ERR_INI_SIZE, UPLOAD_ERR_FORM_SIZE => 'حجم فایل بیش از حد مجاز است.',
                UPLOAD_ERR_NO_FILE => 'فایلی انتخاب نشده است.',
                default => 'بارگذاری فایل با خطا مواجه شد.',
            });
        }
        $tmp = (string) $file['tmp_name'];
        if (!is_uploaded_file($tmp)) {
            throw new RuntimeException('فایل بارگذاری‌شده معتبر نیست.');
        }
        $size = (int) filesize($tmp);
        if ($size <= 0 || $size > $maxBytes) {
            throw new RuntimeException('حجم فایل باید حداکثر ' . fa_num((string) intdiv($maxBytes, 1024)) . ' کیلوبایت باشد.');
        }

        $mime = '';
        if (class_exists(\finfo::class)) {
            $mime = (string) (new \finfo(FILEINFO_MIME_TYPE))->file($tmp);
        } elseif (function_exists('mime_content_type')) {
            $mime = (string) mime_content_type($tmp);
        }
        if (!isset(self::MIME[$mime])) {
            throw new RuntimeException('فقط تصاویر JPG، PNG، WebP و GIF مجاز هستند.');
        }
        $ext = self::MIME[$mime];
        if ($ext === 'ico' && empty($opts['ico'])) {
            throw new RuntimeException('فرمت ICO فقط برای فاوآیکون مجاز است.');
        }

        // Reject anything that smells like code, whatever its declared type.
        $head = (string) file_get_contents($tmp, false, null, 0, min($size, 1048576));
        if (preg_match('/<\?php|<\?=|<script|<html|<svg|<iframe|__halt_compiler/i', $head)) {
            throw new RuntimeException('محتوای فایل مجاز نیست.');
        }

        // Filename extension must match the detected type too.
        $origExt = strtolower((string) pathinfo((string) ($file['name'] ?? ''), PATHINFO_EXTENSION));
        $origExt = $origExt === 'jpeg' ? 'jpg' : $origExt;
        if ($origExt !== $ext && !($ext === 'ico' && $origExt === 'ico')) {
            throw new RuntimeException('پسوند فایل با نوع واقعی آن مطابقت ندارد.');
        }

        $width = $height = 0;
        if ($ext !== 'ico') {
            $info = @getimagesize($tmp);
            if (!$info || $info[0] < 1 || $info[1] < 1 || image_type_to_mime_type($info[2]) !== $mime) {
                throw new RuntimeException('فایل تصویر معتبر نیست.');
            }
            [$width, $height] = $info;
            // Keeps GD decoding within a 128 MB shared-hosting memory_limit.
            if ($width * $height > 16_000_000) {
                throw new RuntimeException('ابعاد تصویر بیش از حد بزرگ است.');
            }
        }

        $sub = date('Y/m');
        $dir = PT_UPLOADS . '/' . $sub;
        if (!is_dir($dir) && !@mkdir($dir, 0755, true) && !is_dir($dir)) {
            throw new RuntimeException('پوشه بارگذاری قابل نوشتن نیست.');
        }
        self::protectDir($dir);

        $name = bin2hex(random_bytes(16));
        $toWebp = (string) Settings::get('convert_webp', '1') === '1';

        $saved = self::reencode($tmp, $ext, $width, $height, $maxDim, $toWebp, $dir . '/' . $name);
        if ($saved === null) {
            // GD unavailable (or GIF/ICO): store the validated original bytes.
            $saved = $ext;
            if (!@copy($tmp, $dir . '/' . $name . '.' . $ext)) {
                throw new RuntimeException('ذخیره فایل ممکن نشد.');
            }
        }
        @chmod($dir . '/' . $name . '.' . $saved, 0644);

        return 'uploads/' . $sub . '/' . $name . '.' . $saved;
    }

    /**
     * Re-encodes raster images through GD. Returns the saved extension or
     * null when the original should be kept.
     */
    private static function reencode(string $tmp, string $ext, int $w, int $h, int $maxDim, bool $toWebp, string $base): ?string
    {
        if (!extension_loaded('gd') || in_array($ext, ['gif', 'ico'], true)) {
            return null;
        }
        $img = match ($ext) {
            'jpg'  => function_exists('imagecreatefromjpeg') ? @imagecreatefromjpeg($tmp) : false,
            'png'  => function_exists('imagecreatefrompng') ? @imagecreatefrompng($tmp) : false,
            'webp' => function_exists('imagecreatefromwebp') ? @imagecreatefromwebp($tmp) : false,
            default => false,
        };
        if (!$img) {
            throw new RuntimeException('فایل تصویر معتبر نیست یا خراب است.');
        }

        if ($w > $maxDim || $h > $maxDim) {
            $ratio = min($maxDim / $w, $maxDim / $h);
            $nw = max(1, (int) round($w * $ratio));
            $nh = max(1, (int) round($h * $ratio));
            $dst = imagecreatetruecolor($nw, $nh);
            imagealphablending($dst, false);
            imagesavealpha($dst, true);
            imagecopyresampled($dst, $img, 0, 0, 0, 0, $nw, $nh, $w, $h);
            imagedestroy($img);
            $img = $dst;
        }

        if (!imageistruecolor($img)) {
            imagepalettetotruecolor($img);
        }
        imagealphablending($img, false);
        imagesavealpha($img, true);

        $out = null;
        if (($toWebp || $ext === 'webp') && function_exists('imagewebp') && @imagewebp($img, $base . '.webp', 82)) {
            $out = 'webp';
        } elseif ($ext === 'png' && @imagepng($img, $base . '.png', 8)) {
            $out = 'png';
        } elseif (@imagejpeg($img, $base . '.jpg', 85)) {
            $out = 'jpg';
        }
        imagedestroy($img);
        if ($out === null) {
            throw new RuntimeException('پردازش تصویر ممکن نشد.');
        }
        return $out;
    }

    /** Deletes an uploaded file referenced by a stored relative path. */
    public static function delete(?string $rel): void
    {
        $rel = (string) $rel;
        if (preg_match('#^uploads/\d{4}/\d{2}/[a-f0-9]{32}\.(webp|jpg|png|gif|ico)$#', $rel)) {
            $path = PT_ROOT . '/public/' . $rel;
            if (is_file($path)) {
                @unlink($path);
            }
        }
    }

    private static function protectDir(string $dir): void
    {
        if (!is_file($dir . '/index.html')) {
            @file_put_contents($dir . '/index.html', '');
        }
    }
}
