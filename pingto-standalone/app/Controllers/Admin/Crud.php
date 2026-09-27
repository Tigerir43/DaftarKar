<?php

declare(strict_types=1);

namespace App\Controllers\Admin;

use App\Core\DB;
use App\Core\Logger;
use App\Core\Sanitizer;
use App\Core\Settings;
use App\Core\Uploader;

/**
 * Generic, definition-driven CRUD for FAQ, tutorials, tutorial categories,
 * games, downloads and pages.
 */
final class Crud
{
    private const RESERVED_SLUGS = ['admin', 'install', 'assets', 'public', 'app', 'config', 'database', 'storage', 'download', 'tutorials', 'games', 'sitemap.xml', 'robots.txt', 'index.php', 'site.webmanifest', 'tools'];

    public static function entities(): array
    {
        static $e = null;
        if ($e !== null) {
            return $e;
        }
        $status = ['published' => 'منتشرشده', 'draft' => 'پیش‌نویس'];
        $seo = [
            '_seo'            => ['type' => 'heading', 'label' => 'سئو'],
            'seo_title'       => ['type' => 'text', 'label' => 'عنوان سئو (اختیاری)', 'max' => 200, 'counter' => 60],
            'seo_description' => ['type' => 'textarea', 'label' => 'توضیحات متا (اختیاری)', 'max' => 320, 'rows' => 2],
        ];

        $e = [
            'faq' => [
                'table' => 'faq', 'title' => 'سوالات متداول', 'singular' => 'پرسش', 'icon' => 'message',
                'sortable' => true, 'order' => '`sort_order` ASC, `id` ASC', 'search' => 'question',
                'list' => ['question' => 'پرسش', 'is_active' => 'نمایش'],
                'fields' => [
                    'question'  => ['type' => 'text', 'label' => 'پرسش', 'required' => true, 'max' => 300],
                    'answer'    => ['type' => 'richtext', 'label' => 'پاسخ', 'required' => true, 'rows' => 8],
                    'is_active' => ['type' => 'checkbox', 'label' => 'نمایش در سایت', 'default' => '1'],
                ],
            ],
            'tutorials' => [
                'table' => 'tutorials', 'title' => 'آموزش‌ها', 'singular' => 'آموزش', 'icon' => 'book',
                'order' => '`published_at` DESC, `id` DESC', 'search' => 'title', 'view' => 'tutorials/',
                'list' => ['title' => 'عنوان', 'category_id' => 'دسته', 'status' => 'وضعیت', 'published_at' => 'تاریخ انتشار'],
                'fields' => [
                    'title'        => ['type' => 'text', 'label' => 'عنوان', 'required' => true, 'max' => 200],
                    'slug'         => ['type' => 'slug', 'label' => 'نامک (آدرس)', 'from' => 'title', 'desc' => 'خالی = ساخت خودکار از عنوان.', 'max' => 191],
                    'category_id'  => ['type' => 'select', 'label' => 'دسته‌بندی', 'choices' => 'categories'],
                    'excerpt'      => ['type' => 'textarea', 'label' => 'خلاصه', 'max' => 500, 'rows' => 3],
                    'content'      => ['type' => 'richtext', 'label' => 'متن آموزش', 'required' => true, 'rows' => 18],
                    'cover'        => ['type' => 'image', 'label' => 'تصویر شاخص'],
                    'status'       => ['type' => 'select', 'label' => 'وضعیت', 'choices' => $status, 'default' => 'published'],
                    'published_at' => ['type' => 'datetime', 'label' => 'تاریخ انتشار'],
                ] + $seo,
            ],
            'categories' => [
                'table' => 'tutorial_categories', 'title' => 'دسته‌های آموزش', 'singular' => 'دسته', 'icon' => 'folder',
                'sortable' => true, 'order' => '`sort_order` ASC, `id` ASC', 'view' => 'tutorials/category/',
                'list' => ['name' => 'نام', 'slug' => 'نامک'],
                'fields' => [
                    'name'        => ['type' => 'text', 'label' => 'نام دسته', 'required' => true, 'max' => 120],
                    'slug'        => ['type' => 'slug', 'label' => 'نامک', 'from' => 'name', 'max' => 191],
                    'description' => ['type' => 'textarea', 'label' => 'توضیح', 'max' => 500, 'rows' => 3],
                ],
            ],
            'games' => [
                'table' => 'games', 'title' => 'بازی‌ها', 'singular' => 'بازی', 'icon' => 'gamepad',
                'sortable' => true, 'order' => '`sort_order` ASC, `id` ASC', 'search' => 'name', 'view' => 'games/',
                'list' => ['logo' => 'لوگو', 'name' => 'نام', 'is_active' => 'نمایش'],
                'fields' => [
                    'name'              => ['type' => 'text', 'label' => 'نام بازی', 'required' => true, 'max' => 120],
                    'slug'              => ['type' => 'slug', 'label' => 'نامک', 'from' => 'name', 'max' => 191],
                    'logo'              => ['type' => 'image', 'label' => 'لوگو (ترجیحاً سفید با پس‌زمینه شفاف)'],
                    'style'             => ['type' => 'select', 'label' => 'سبک نوشته (وقتی لوگو ندارد)', 'choices' => ['bold' => 'ضخیم', 'italic' => 'مورب', 'wide' => 'کشیده', 'stacked' => 'دو خطی'], 'default' => 'bold'],
                    'short_description' => ['type' => 'text', 'label' => 'توضیح کوتاه', 'max' => 300],
                    'description'       => ['type' => 'richtext', 'label' => 'توضیحات کامل', 'rows' => 10],
                    'is_active'         => ['type' => 'checkbox', 'label' => 'نمایش در سایت', 'default' => '1'],
                ] + $seo,
            ],
            'downloads' => [
                'table' => 'downloads', 'title' => 'نسخه‌ها و دانلود', 'singular' => 'نسخه', 'icon' => 'download',
                'order' => '`release_date` DESC, `id` DESC',
                'list' => ['version' => 'نسخه', 'release_date' => 'تاریخ انتشار', 'file_size' => 'حجم', 'is_current' => 'نسخه فعلی'],
                'fields' => [
                    'version'      => ['type' => 'text', 'label' => 'شماره نسخه', 'required' => true, 'max' => 40, 'desc' => 'مثال: 1.4.2'],
                    'download_url' => ['type' => 'url', 'label' => 'لینک دانلود', 'max' => 500, 'desc' => 'لینک مستقیم فایل نصبی (https).'],
                    'file_size'    => ['type' => 'text', 'label' => 'حجم فایل', 'max' => 40, 'desc' => 'مثال: ۴۸ مگابایت'],
                    'release_date' => ['type' => 'date', 'label' => 'تاریخ انتشار', 'required' => true],
                    'changelog'    => ['type' => 'textarea', 'label' => 'تغییرات (هر خط یک مورد)', 'rows' => 6, 'max' => 5000],
                    'is_current'   => ['type' => 'checkbox', 'label' => 'این نسخه، نسخه فعلی سایت است', 'default' => '1'],
                ],
            ],
            'pages' => [
                'table' => 'pages', 'title' => 'صفحات', 'singular' => 'صفحه', 'icon' => 'file',
                'sortable' => true, 'order' => '`sort_order` ASC, `id` ASC', 'search' => 'title', 'view' => '',
                'list' => ['title' => 'عنوان', 'slug' => 'نامک', 'status' => 'وضعیت', 'in_footer' => 'در فوتر'],
                'fields' => [
                    'title'     => ['type' => 'text', 'label' => 'عنوان', 'required' => true, 'max' => 200],
                    'slug'      => ['type' => 'slug', 'label' => 'نامک (آدرس)', 'from' => 'title', 'max' => 191],
                    'content'   => ['type' => 'richtext', 'label' => 'محتوا', 'rows' => 16],
                    'status'    => ['type' => 'select', 'label' => 'وضعیت', 'choices' => $status, 'default' => 'published'],
                    'in_footer' => ['type' => 'checkbox', 'label' => 'نمایش لینک در فوتر', 'default' => '1'],
                ] + $seo,
            ],
        ];
        return $e;
    }

    private static function def(string $entity): ?array
    {
        $def = self::entities()[$entity] ?? null;
        if ($def) {
            foreach ($def['fields'] as $k => $f) {
                if (($f['choices'] ?? null) === 'categories') {
                    $choices = ['' => '— بدون دسته —'];
                    foreach (DB::all('SELECT `id`,`name` FROM ' . DB::t('tutorial_categories') . ' ORDER BY `sort_order`, `id`') as $c) {
                        $choices[(string) $c['id']] = (string) $c['name'];
                    }
                    $def['fields'][$k]['choices'] = $choices;
                }
            }
        }
        return $def;
    }

    public static function index(string $entity): void
    {
        $def = self::def($entity);
        if (!$def) {
            Panel::notFound();
            return;
        }
        $q = Sanitizer::text($_GET['q'] ?? '', 80);
        $page = max(1, (int) ($_GET['page'] ?? 1));
        $per = !empty($def['sortable']) && $q === '' ? 500 : 25;

        $where = '';
        $params = [];
        if ($q !== '' && !empty($def['search'])) {
            $where = ' WHERE `' . $def['search'] . '` LIKE ?';
            $params[] = '%' . addcslashes($q, '%_\\') . '%';
        }
        $total = (int) DB::value('SELECT COUNT(*) FROM ' . DB::t($def['table']) . $where, $params);
        $rows = DB::all('SELECT * FROM ' . DB::t($def['table']) . $where . ' ORDER BY ' . $def['order'] . ' LIMIT ' . $per . ' OFFSET ' . (($page - 1) * $per), $params);

        Panel::render('crud-list', [
            'entity' => $entity,
            'def'    => $def,
            'rows'   => $rows,
            'q'      => $q,
            'page'   => $page,
            'pages'  => max(1, (int) ceil($total / $per)),
            'total'  => $total,
        ]);
    }

    public static function form(string $entity, ?string $id = null): void
    {
        $def = self::def($entity);
        if (!$def) {
            Panel::notFound();
            return;
        }
        $row = null;
        if ($id !== null) {
            $row = DB::find($def['table'], (int) $id);
            if (!$row) {
                Panel::notFound();
                return;
            }
        }
        $values = $_SESSION['_old'][$entity] ?? null;
        unset($_SESSION['_old'][$entity]);
        if (!is_array($values)) {
            $values = [];
            foreach ($def['fields'] as $k => $f) {
                $values[$k] = $row[$k] ?? match ($f['type']) {
                    'datetime' => date('Y-m-d H:i:s'),
                    'date'     => date('Y-m-d'),
                    default    => $f['default'] ?? '',
                };
            }
        }
        if ($row) {
            // Image fields always show the stored file.
            foreach ($def['fields'] as $k => $f) {
                if ($f['type'] === 'image') {
                    $values[$k] = $row[$k];
                }
            }
        }
        Panel::render('crud-form', ['entity' => $entity, 'def' => $def, 'row' => $row, 'values' => $values]);
    }

    public static function save(string $entity): void
    {
        $def = self::def($entity);
        if (!$def) {
            Panel::notFound();
            return;
        }
        $id = (int) ($_POST['id'] ?? 0);
        $row = $id > 0 ? DB::find($def['table'], $id) : null;
        if ($id > 0 && !$row) {
            Panel::notFound();
            return;
        }

        $data = [];
        $errors = [];
        $uploaded = [];
        $obsolete = [];
        foreach ($def['fields'] as $k => $f) {
            if ($f['type'] === 'heading') {
                continue;
            }
            $raw = $_POST[$k] ?? null;
            $raw = is_scalar($raw) ? (string) $raw : '';
            $max = (int) ($f['max'] ?? 0);

            switch ($f['type']) {
                case 'image':
                    $current = (string) ($row[$k] ?? '');
                    $new = $current;
                    if (!empty($_POST['remove__' . $k])) {
                        $new = '';
                    }
                    $file = $_FILES['img__' . $k] ?? null;
                    if (is_array($file) && ($file['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_NO_FILE) {
                        try {
                            $new = Uploader::image($file, ['max_dim' => 1600]);
                            Logger::log('upload', $new);
                        } catch (\RuntimeException $e) {
                            $errors[] = $f['label'] . ': ' . $e->getMessage();
                        }
                    }
                    if ($new !== $current) {
                        if ($new !== '') {
                            $uploaded[] = $new;
                        }
                        if ($current !== '') {
                            $obsolete[] = $current;
                        }
                    }
                    $v = $new;
                    break;
                case 'richtext':
                    $v = Sanitizer::richText($raw);
                    break;
                case 'textarea':
                    $v = Sanitizer::multiline($raw, $max ?: 10000);
                    break;
                case 'checkbox':
                    $v = $raw === '1' ? 1 : 0;
                    break;
                case 'select':
                    $v = array_key_exists($raw, $f['choices']) ? $raw : (string) ($f['default'] ?? '');
                    if ($k === 'category_id') {
                        $v = $v === '' ? null : (int) $v;
                    }
                    break;
                case 'url':
                    $v = Sanitizer::link($raw);
                    if ($raw !== '' && $v === '') {
                        $errors[] = $f['label'] . ': آدرس معتبر نیست.';
                    }
                    break;
                case 'date':
                    $v = preg_match('/^\d{4}-\d{2}-\d{2}$/', $raw) && strtotime($raw) ? $raw : date('Y-m-d');
                    break;
                case 'datetime':
                    $ts = strtotime(str_replace('T', ' ', $raw));
                    $v = date('Y-m-d H:i:s', $ts ?: time());
                    break;
                case 'slug':
                    $source = Sanitizer::text($_POST[$f['from']] ?? '', 200);
                    $v = pt_slugify($raw !== '' ? $raw : $source);
                    if ($v === '') {
                        $v = $entity . '-' . bin2hex(random_bytes(3));
                    }
                    break;
                default:
                    $v = Sanitizer::text($raw, $max ?: 500);
            }
            if (!empty($f['required']) && ($v === '' || $v === null)) {
                $errors[] = 'فیلد «' . $f['label'] . '» الزامی است.';
            }
            $data[$k] = $v;
        }

        // Unique slugs (and no collision with system routes for pages).
        if (isset($data['slug'])) {
            if ($entity === 'pages' && in_array($data['slug'], self::RESERVED_SLUGS, true)) {
                $errors[] = 'این نامک برای سیستم رزرو شده است.';
            }
            $exists = (int) DB::value('SELECT COUNT(*) FROM ' . DB::t($def['table']) . ' WHERE `slug`=? AND `id`<>?', [$data['slug'], $id]);
            if ($exists) {
                $errors[] = 'این نامک قبلاً استفاده شده است.';
            }
        }
        if ($entity === 'downloads' && !preg_match('/^[0-9A-Za-z.\-+ ]{1,40}$/', (string) $data['version'])) {
            $errors[] = 'شماره نسخه معتبر نیست.';
        }

        if ($errors) {
            // Nothing is saved: discard files uploaded during this request.
            array_map([Uploader::class, 'delete'], $uploaded);
            $_SESSION['_old'][$entity] = $data;
            $to = $entity . ($id ? '/' . $id . '/edit' : '/new');
            Panel::back($to, 'error', implode(' ', $errors));
        }

        $now = date('Y-m-d H:i:s');
        $data['updated_at'] = $now;
        $pdo = DB::pdo();
        $pdo->beginTransaction();
        try {
            if ($entity === 'downloads' && (int) $data['is_current'] === 1) {
                DB::run('UPDATE ' . DB::t('downloads') . ' SET `is_current`=0');
            }
            if ($row) {
                DB::update($def['table'], $data, $id);
            } else {
                $data['created_at'] = $now;
                if (!empty($def['sortable'])) {
                    $data['sort_order'] = (int) DB::value('SELECT COALESCE(MAX(`sort_order`),0)+1 FROM ' . DB::t($def['table']));
                }
                $id = DB::insert($def['table'], $data);
            }
            $pdo->commit();
        } catch (\Throwable $e) {
            $pdo->rollBack();
            array_map([Uploader::class, 'delete'], $uploaded);
            throw $e;
        }
        array_map([Uploader::class, 'delete'], $obsolete);
        Settings::flush();
        Logger::log($entity . ($row ? '_updated' : '_created'), '#' . $id);
        Panel::back($entity . '/' . $id . '/edit', 'success', $def['singular'] . ' با موفقیت ذخیره شد.');
    }

    public static function delete(string $entity, string $id): void
    {
        $def = self::def($entity);
        if (!$def) {
            Panel::notFound();
            return;
        }
        $row = DB::find($def['table'], (int) $id);
        if ($row) {
            foreach ($def['fields'] as $k => $f) {
                if ($f['type'] === 'image') {
                    Uploader::delete((string) $row[$k]);
                }
            }
            if ($entity === 'categories') {
                DB::run('UPDATE ' . DB::t('tutorials') . ' SET `category_id`=NULL WHERE `category_id`=?', [(int) $id]);
            }
            DB::delete($def['table'], (int) $id);
            Settings::flush();
            Logger::log($entity . '_deleted', '#' . (int) $id, 'notice');
        }
        Panel::back($entity, 'success', $def['singular'] . ' حذف شد.');
    }

    public static function sort(string $entity): void
    {
        $def = self::def($entity);
        if (!$def || empty($def['sortable'])) {
            Panel::notFound();
            return;
        }
        $ids = array_values(array_filter(array_map('intval', (array) ($_POST['ids'] ?? [])), static fn ($i) => $i > 0));
        $pdo = DB::pdo();
        $pdo->beginTransaction();
        foreach ($ids as $pos => $rid) {
            DB::run('UPDATE ' . DB::t($def['table']) . ' SET `sort_order`=? WHERE `id`=?', [$pos + 1, $rid]);
        }
        $pdo->commit();
        Settings::flush();
        Logger::log($entity . '_sorted', count($ids) . ' items');
        Panel::back($entity, 'success', 'ترتیب ذخیره شد.');
    }

    /** Human readable list cell. */
    public static function cell(string $entity, string $key, array $row, array $def): string
    {
        $v = $row[$key] ?? '';
        $f = $def['fields'][$key] ?? ['type' => 'text'];
        return match (true) {
            $f['type'] === 'checkbox' => (int) $v === 1 ? '<span class="ad-badge ad-badge--ok">بله</span>' : '<span class="ad-badge">خیر</span>',
            $f['type'] === 'image'    => upload_url((string) $v) !== '' ? '<img class="ad-thumb" src="' . e(upload_url((string) $v)) . '" alt="">' : '<span class="ad-muted">—</span>',
            $f['type'] === 'select'   => e((string) ($f['choices'][(string) $v] ?? $v)),
            $f['type'] === 'date', $f['type'] === 'datetime' => '<span title="' . e((string) $v) . '">' . e(fa_date((string) $v)) . '</span>',
            default                   => e(mb_strimwidth((string) $v, 0, 90, '…')),
        };
    }
}
