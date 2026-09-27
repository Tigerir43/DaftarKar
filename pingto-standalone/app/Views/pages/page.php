<?php
/**
 * Static page (about, privacy, terms, …).
 *
 * @var array $p
 */

use App\Core\Sanitizer;

page_banner((string) $p['title']);
?>
<div class="pt-container pt-page">
    <article class="pt-article">
        <div class="pt-entry"><?= Sanitizer::richText((string) $p['content']) ?></div>
    </article>
</div>
