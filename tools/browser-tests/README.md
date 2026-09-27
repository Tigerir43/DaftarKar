# Installer browser tests (dev only, not shipped)

Checks that the installer's Continue button is visible without scrolling in
real Firefox / Edge (Selenium Grid images), with and without EasyList cosmetic
filtering (the rules uBlock Origin, AdBlock Plus and AdGuard apply).

```bash
npm i @ghostery/adblocker && pip install selenium
mkdir -p lists && for f in easylist_general_hide easylist_specific_hide; do
  curl -so lists/$f.txt https://raw.githubusercontent.com/easylist/easylist/master/easylist/$f.txt; done
# site under test on http://localhost:8082 (fresh, not installed)
BROWSER=firefox LABEL=ff ./matrix.sh selenium/standalone-firefox:latest
BROWSER=firefox LABEL=ff115 ./matrix.sh selenium/standalone-firefox:115.0.3-20260909
BROWSER=edge LABEL=edge ./matrix.sh selenium/standalone-edge:latest
```

`ffprof/chrome/userChrome.css` lifts Firefox's 500 px minimum window width so
the "mobile" run gets a real 390 px viewport (like Responsive Design Mode).
