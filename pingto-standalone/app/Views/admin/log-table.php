<?php
/**
 * @var array $rows
 */
?>
<div class="pa-table-wrap">
    <table class="pa-table">
        <thead><tr><th>زمان</th><th>رویداد</th><th>جزئیات</th><th>IP</th><th>مدیر</th></tr></thead>
        <tbody>
        <?php foreach ($rows as $r) : ?>
            <tr class="pa-log--<?= e($r['level']) ?>">
                <td dir="ltr"><?= e($r['created_at']) ?></td>
                <td><code><?= e($r['event']) ?></code></td>
                <td class="pa-ellipsis" dir="auto"><?= e($r['message']) ?></td>
                <td dir="ltr"><?= e($r['ip']) ?></td>
                <td><?= e((string) ($r['username'] ?? ($r['admin_id'] ?? '—'))) ?></td>
            </tr>
        <?php endforeach; ?>
        <?php if (!$rows) : ?><tr><td colspan="5" class="pa-muted">رویدادی ثبت نشده است.</td></tr><?php endif; ?>
        </tbody>
    </table>
</div>
