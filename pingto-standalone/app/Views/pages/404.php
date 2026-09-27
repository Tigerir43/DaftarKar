<section class="pt-404">
    <div class="pt-container">
        <div class="pt-404__code" aria-hidden="true">
            <span>4</span><span class="pt-404__loss">0</span><span>4</span>
        </div>
        <span class="pt-pill"><span class="pt-pulse pt-pulse--danger" aria-hidden="true"></span><bdi dir="ltr">Packet Loss: 100%</bdi></span>
        <h1 class="pt-404__title">این صفحه مثل یک پکت گم‌شده، به مقصد نرسید!</h1>
        <p class="pt-404__text">صفحه‌ای که دنبالش هستید وجود ندارد یا جابجا شده است. از مسیر پایدار زیر به خانه برگردید.</p>
        <div class="pt-404__actions">
            <a class="pt-btn pt-btn--primary pt-btn--md" href="<?= e(url('/')) ?>"><?= icon('home', 18) ?><span>بازگشت به صفحه اصلی</span></a>
            <?php download_button('md', '', '', 'pt-btn--ghost'); ?>
        </div>
        <div class="pt-404__search">
            <form class="pt-search-form" role="search" method="get" action="<?= e(url('tutorials')) ?>">
                <label class="screen-reader-text" for="pt-s404">جستجو در آموزش‌ها</label>
                <input class="pt-search-form__input" id="pt-s404" type="search" name="q" placeholder="جستجو در آموزش‌ها…" maxlength="80">
                <button class="pt-search-form__btn" type="submit" aria-label="جستجو"><?= icon('search', 18) ?></button>
            </form>
        </div>
    </div>
</section>
