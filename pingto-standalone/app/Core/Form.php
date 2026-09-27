<?php

declare(strict_types=1);

namespace App\Core;

/**
 * Admin form field renderer. Every value is escaped; field names come from
 * code-defined schemas only.
 */
final class Form
{
    public static function field(string $name, array $f, mixed $value, string $id = ''): string
    {
        $id = $id !== '' ? $id : 'f-' . preg_replace('/[^a-z0-9_-]/i', '-', $name);
        $label = (string) ($f['label'] ?? '');
        $desc = isset($f['desc']) ? '<p class="pa-desc">' . e($f['desc']) . '</p>' : '';
        $req = !empty($f['required']) ? ' required' : '';
        $max = isset($f['max']) ? ' maxlength="' . (int) $f['max'] . '"' : '';
        $type = (string) $f['type'];

        if ($type === 'heading') {
            return '<h3 class="pa-heading">' . e($label) . '</h3>';
        }
        if ($type === 'checkbox') {
            return '<div class="pa-field pa-field--check"><input type="hidden" name="' . e($name) . '" value="0">'
                . '<label class="pa-switch"><input type="checkbox" id="' . e($id) . '" name="' . e($name) . '" value="1"' . ((string) $value === '1' ? ' checked' : '') . '>'
                . '<span class="pa-switch__ui" aria-hidden="true"></span><span>' . e($label) . '</span></label>' . $desc . '</div>';
        }
        if ($type === 'repeater') {
            return self::repeater($name, $f, is_array($value) ? $value : []);
        }

        $html = '<div class="pa-field pa-field--' . e($type) . '"><label class="pa-label" for="' . e($id) . '">' . e($label) . (!empty($f['required']) ? ' <b class="pa-req">*</b>' : '') . '</label>';

        switch ($type) {
            case 'textarea':
            case 'css':
            case 'code':
            case 'badge':
                $rows = (int) ($f['rows'] ?? ($type === 'textarea' ? 4 : 8));
                $ltr = in_array($type, ['css', 'code', 'badge'], true) ? ' dir="ltr" class="pa-code" spellcheck="false"' : '';
                $html .= '<textarea id="' . e($id) . '" name="' . e($name) . '" rows="' . $rows . '"' . $ltr . $req . $max . '>' . e((string) $value) . '</textarea>';
                break;
            case 'richtext':
                $html .= '<div class="pa-rte" data-rte>'
                    . '<div class="pa-rte__bar" role="toolbar" aria-label="ابزار ویرایش">'
                    . self::rteBtn('h2', 'H2') . self::rteBtn('h3', 'H3') . self::rteBtn('p', '¶') . self::rteBtn('strong', 'B') . self::rteBtn('em', 'I')
                    . self::rteBtn('ul', '• فهرست') . self::rteBtn('ol', '۱. فهرست') . self::rteBtn('blockquote', '❝') . self::rteBtn('code', '</>')
                    . self::rteBtn('a', 'لینک') . self::rteBtn('img', 'تصویر') . self::rteBtn('preview', 'پیش‌نمایش')
                    . '</div>'
                    . '<textarea id="' . e($id) . '" name="' . e($name) . '" rows="' . (int) ($f['rows'] ?? 14) . '" dir="auto"' . $req . '>' . e((string) $value) . '</textarea>'
                    . '<div class="pa-rte__preview" hidden></div></div>';
                break;
            case 'select':
                $html .= '<select id="' . e($id) . '" name="' . e($name) . '"' . $req . '>';
                foreach ((array) $f['choices'] as $k => $v) {
                    $html .= '<option value="' . e((string) $k) . '"' . ((string) $k === (string) $value ? ' selected' : '') . '>' . e($v) . '</option>';
                }
                $html .= '</select>';
                break;
            case 'color':
                $html .= '<div class="pa-color"><input type="color" id="' . e($id) . '" name="' . e($name) . '" value="' . e((string) $value) . '"><code dir="ltr">' . e((string) $value) . '</code></div>';
                break;
            case 'number':
                $html .= '<input type="number" id="' . e($id) . '" name="' . e($name) . '" value="' . e((string) $value) . '"'
                    . (isset($f['min']) ? ' min="' . (int) $f['min'] . '"' : '') . (isset($f['max']) ? ' max="' . (int) $f['max'] . '"' : '') . $req . ' dir="ltr">';
                break;
            case 'image':
                $src = upload_url((string) $value);
                $html .= '<div class="pa-image">'
                    . '<div class="pa-image__preview">' . ($src !== '' ? '<img src="' . e($src) . '" alt="">' : '<span>بدون تصویر</span>') . '</div>'
                    . '<div class="pa-image__controls"><input type="file" id="' . e($id) . '" name="img__' . e($name) . '" accept="image/png,image/jpeg,image/webp,image/gif' . (!empty($f['ico']) ? ',image/x-icon,.ico' : '') . '" data-image-input>'
                    . ($src !== '' ? '<label class="pa-inline-check"><input type="checkbox" name="remove__' . e($name) . '" value="1"> حذف تصویر فعلی</label>' : '')
                    . '<p class="pa-desc">JPG، PNG، WebP' . (!empty($f['ico']) ? '، ICO' : '') . ' یا GIF — حداکثر ' . fa_num((int) Settings::get('upload_max_kb', 2048)) . ' کیلوبایت.</p></div></div>';
                break;
            case 'date':
                $html .= '<input type="date" id="' . e($id) . '" name="' . e($name) . '" value="' . e((string) $value) . '" dir="ltr"' . $req . '>';
                break;
            case 'datetime':
                $v = $value ? date('Y-m-d\TH:i', (int) strtotime((string) $value)) : '';
                $html .= '<input type="datetime-local" id="' . e($id) . '" name="' . e($name) . '" value="' . e($v) . '" dir="ltr"' . $req . '>';
                break;
            case 'url':
            case 'email':
            case 'slug':
                $html .= '<input type="' . ($type === 'email' ? 'email' : 'text') . '" id="' . e($id) . '" name="' . e($name) . '" value="' . e((string) $value) . '" dir="' . ($type === 'slug' ? 'auto' : 'ltr') . '"'
                    . ($type === 'slug' ? ' data-slug="' . e((string) ($f['from'] ?? '')) . '"' : '') . $req . $max . '>';
                break;
            default:
                $html .= '<input type="text" id="' . e($id) . '" name="' . e($name) . '" value="' . e((string) $value) . '"' . $req . $max
                    . (!empty($f['counter']) ? ' data-counter="' . (int) $f['counter'] . '"' : '') . '>';
        }
        return $html . $desc . '</div>';
    }

    private static function rteBtn(string $cmd, string $label): string
    {
        return '<button type="button" class="pa-rte__btn" data-cmd="' . e($cmd) . '">' . e($label) . '</button>';
    }

    private static function repeater(string $name, array $f, array $rows): string
    {
        $titleField = (string) ($f['title_field'] ?? '');
        $html = '<div class="pa-field pa-repeater" data-repeater data-name="' . e($name) . '">'
            . '<div class="pa-label">' . e((string) ($f['label'] ?? '')) . '</div>'
            . (isset($f['desc']) ? '<p class="pa-desc">' . e($f['desc']) . '</p>' : '')
            . '<ol class="pa-repeater__rows" data-rows>';
        foreach (array_values($rows) as $i => $row) {
            $html .= self::repeaterRow($name, $f, (string) $i, is_array($row) ? $row : [], $titleField);
        }
        $html .= '</ol>'
            . '<template data-template>' . self::repeaterRow($name, $f, '__i__', [], $titleField) . '</template>'
            . '<button type="button" class="pa-btn pa-btn--ghost pa-btn--sm" data-add>+ ' . e((string) ($f['add_label'] ?? 'افزودن')) . '</button>'
            // Always submit the key so "all rows removed" is saved as an empty list.
            . '<input type="hidden" name="' . e($name) . '[__present]" value="1">'
            . '</div>';
        return $html;
    }

    private static function repeaterRow(string $name, array $f, string $i, array $row, string $titleField): string
    {
        $title = $titleField !== '' ? (string) ($row[$titleField] ?? '') : '';
        if ($titleField !== '' && isset($f['fields'][$titleField]['choices'][$title])) {
            $title = (string) $f['fields'][$titleField]['choices'][$title];
        }
        $html = '<li class="pa-row" data-row><div class="pa-row__head"><span class="pa-row__title" data-row-title>' . e($title !== '' ? $title : 'مورد جدید') . '</span>'
            . '<span class="pa-row__tools"><button type="button" class="pa-icon-btn" data-up title="بالا" aria-label="انتقال به بالا">▲</button>'
            . '<button type="button" class="pa-icon-btn" data-down title="پایین" aria-label="انتقال به پایین">▼</button>'
            . '<button type="button" class="pa-icon-btn pa-icon-btn--danger" data-remove title="حذف" aria-label="حذف">✕</button></span></div><div class="pa-row__body">';
        foreach ($f['fields'] as $sk => $sf) {
            $val = $row[$sk] ?? ($sf['default'] ?? ($sf['type'] === 'checkbox' ? '0' : ''));
            $field = self::field($name . '[' . $i . '][' . $sk . ']', $sf, $val, 'f-' . $name . '-' . $i . '-' . $sk);
            if ($sk === $titleField) {
                $field = str_replace('<input type="text"', '<input type="text" data-title-source', $field);
                $field = str_replace('<select ', '<select data-title-source ', $field);
            }
            $html .= $field;
        }
        return $html . '</div></li>';
    }
}
