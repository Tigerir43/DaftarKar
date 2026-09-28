#!/usr/bin/env python3
"""
Pingto regression tests (standard library only).

Runs against a FRESH, not-yet-installed copy of pingto-standalone:

  1. Installs through the real wizard with site name "Test Site".
  2. Verifies homepage <title>, header logo, og:site_name, og:title,
     twitter:title and Organization JSON-LD use "Test Site".
  3. Logs into /admin, changes «نام سایت» to "New Site" through the real
     settings form (all fields re-submitted like a browser).
  4. Verifies every one of those outputs now says "New Site" (and never
     "Test Site"), including inner-page title suffixes and the manifest.
  5. Sitemap: Content-Type, well-formed XML, sitemaps.org namespace,
     absolute same-host URLs, W3C lastmod, includes home/download/pages/
     tutorials/categories/games, excludes admin/install/drafts/scheduled,
     Persian slugs percent-encoded and resolvable.
  6. robots.txt: Sitemap line with the absolute sitemap URL.

Usage:
  python3 regression.py --url http://localhost:8082 --db-host 127.0.0.1 \
      --db-name cp_pingto --db-user cp_pingto --db-pass 'secret'
"""

import argparse
import html.parser
import http.cookiejar
import json
import re
import sys
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime, timedelta

PASS, FAIL = 0, 0


def check(ok, label, detail=''):
    global PASS, FAIL
    if ok:
        PASS += 1
        print(f'  PASS  {label}')
    else:
        FAIL += 1
        print(f'  FAIL  {label}  {detail}')


class Client:
    def __init__(self, base):
        self.base = base.rstrip('/')
        self.jar = http.cookiejar.CookieJar()
        self.op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(self.jar))

    def req(self, path, data=None):
        url = path if path.startswith('http') else self.base + path
        body = urllib.parse.urlencode([tuple(x) for x in data] if isinstance(data, list) else data, doseq=True).encode() if data is not None else None
        r = urllib.request.Request(url, data=body, headers={'Origin': self.base, 'User-Agent': 'pingto-regression'})
        try:
            resp = self.op.open(r, timeout=30)
            return resp.status, resp.headers, resp.read().decode('utf-8'), resp.geturl()
        except urllib.error.HTTPError as e:
            return e.code, e.headers, e.read().decode('utf-8', 'replace'), url


class FormParser(html.parser.HTMLParser):
    """Collects the fields of the first <form> whose action contains `match`, like a browser would submit them."""

    def __init__(self, match):
        super().__init__()
        self.match, self.inside, self.fields, self.action = match, False, [], None
        self._ta = self._sel = None

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == 'form' and self.action is None and self.match in (a.get('action') or ''):
            self.inside, self.action = True, a.get('action')
        if not self.inside:
            return
        if tag == 'input' and a.get('name') and a.get('type') not in ('file', 'submit'):
            if a.get('type') == 'checkbox' and 'checked' not in a:
                return
            self.fields.append([a['name'], a.get('value', '')])
        elif tag == 'textarea' and a.get('name'):
            self._ta = [a['name'], '']
        elif tag == 'select' and a.get('name'):
            self._sel = [a['name'], None]
        elif tag == 'option' and self._sel is not None:
            if self._sel[1] is None or 'selected' in a:
                self._sel[1] = a.get('value', '')

    def handle_data(self, data):
        if self._ta is not None:
            self._ta[1] += data

    def handle_endtag(self, tag):
        if tag == 'textarea' and self._ta is not None:
            self.fields.append(self._ta)
            self._ta = None
        elif tag == 'select' and self._sel is not None:
            self.fields.append([self._sel[0], self._sel[1] or ''])
            self._sel = None
        elif tag == 'form' and self.inside:
            self.inside = False


def form(page_html, match):
    p = FormParser(match)
    p.feed(page_html)
    return p


def meta(page, attr, key):
    m = re.search(r'<meta %s="%s" content="([^"]*)"' % (attr, re.escape(key)), page)
    return html.unescape(m.group(1)) if m else None


def name_outputs(page):
    ld = re.search(r'<script type="application/ld\+json">(.*?)</script>', page, re.S)
    graph = json.loads(ld.group(1))['@graph'] if ld else []
    org = next((n.get('name') for n in graph if n.get('@type') == 'Organization'), None)
    site = next((n.get('name') for n in graph if n.get('@type') == 'WebSite'), None)
    title = re.search(r'<title>(.*?)</title>', page, re.S)
    logo = re.search(r'pt-logo--header"[^>]*>.*?<span class="pt-logo__text">(.*?)</span>', page, re.S)
    return {
        '<title>': html.unescape(title.group(1)) if title else None,
        'header logo text': html.unescape(logo.group(1)) if logo else None,
        'og:site_name': meta(page, 'property', 'og:site_name'),
        'og:title': meta(page, 'property', 'og:title'),
        'twitter:title': meta(page, 'name', 'twitter:title'),
        'JSON-LD Organization': org,
        'JSON-LD WebSite': site,
    }


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--url', required=True)
    ap.add_argument('--db-host', default='127.0.0.1')
    ap.add_argument('--db-port', default='3306')
    ap.add_argument('--db-name', required=True)
    ap.add_argument('--db-user', required=True)
    ap.add_argument('--db-pass', required=True)
    ap.add_argument('--prefix', default='rt_')
    args = ap.parse_args()
    base = args.url.rstrip('/')
    c = Client(base)
    admin_pw = 'Regress!on2026x'

    print('[1] Install with site name "Test Site"')
    st, _, page, _ = c.req('/install/?step=setup')
    f = form(page, 'step=setup')
    check(st == 200 and f.action, 'installer step 2 reachable', st)
    data = dict(f.fields)
    data.update({'site_url': base, 'site_name': 'Test Site', 'db_host': args.db_host, 'db_port': args.db_port,
                 'db_name': args.db_name, 'db_user': args.db_user, 'db_pass': args.db_pass, 'db_prefix': args.prefix,
                 'username': 'owner', 'email': '', 'password': admin_pw, 'password2': admin_pw})
    st, _, page, _ = c.req('/install/?step=setup', data)
    check('نصب با موفقیت انجام شد' in page, 'installation completed', re.findall(r'role="alert">([^<]+)', page))

    print('[2] Homepage uses "Test Site"')
    st, _, home, _ = c.req('/')
    for k, v in name_outputs(home).items():
        check(v is not None and 'Test Site' in v, f'{k} = {v!r}')

    print('[3] Change site name to "New Site" in /admin')
    st, _, page, _ = c.req('/admin/login')
    token = dict(form(page, '/admin/login').fields).get('_token')
    st, _, page, url = c.req('/admin/login', {'_token': token, 'username': 'owner', 'password': admin_pw})
    check(url.rstrip('/').endswith('/admin'), 'admin login', url)
    st, _, page, _ = c.req('/admin/settings/site?tab=general')
    f = form(page, '/admin/settings/site')
    fields = [[k, 'New Site' if k == 'site_name' else v] for k, v in f.fields]
    check(any(k == 'site_name' for k, _ in fields), 'settings form has site_name')
    st, _, page, _ = c.req(html.unescape(f.action), fields)
    check('تغییرات با موفقیت ذخیره شد' in page, 'settings saved')
    st, _, page, _ = c.req('/admin/settings/site?tab=general')
    check('value="New Site"' in page, 'admin form shows the new value after reload')

    print('[4] Homepage immediately uses "New Site" (no manual DB edits)')
    st, _, home, _ = c.req('/')
    for k, v in name_outputs(home).items():
        check(v is not None and 'New Site' in v and 'Test Site' not in v, f'{k} = {v!r}')
    check('Test Site' not in home, 'no "Test Site" left anywhere in homepage HTML')
    st, _, dl, _ = c.req('/download')
    t = re.search(r'<title>(.*?)</title>', dl).group(1)
    check(t.endswith('New Site'), f'inner page title suffix = {t!r}')
    st, _, mf, _ = c.req('/site.webmanifest')
    check(json.loads(mf).get('name') == 'New Site', 'web manifest name')

    print('[4b] Optional overrides still win, and fall back to the site name when cleared')
    def save_general(changes):
        st, _, page, _ = c.req('/admin/settings/site?tab=general')
        f = form(page, '/admin/settings/site')
        c.req(html.unescape(f.action), [[k, changes.get(k, v)] for k, v in f.fields])
    save_general({'logo_text': 'Custom Logo'})
    o = name_outputs(c.req('/')[2])
    check(o['header logo text'] == 'Custom Logo' and 'New Site' in o['<title>'], f'logo_text override -> {o["header logo text"]!r}, title {o["<title>"]!r}')
    save_general({'logo_text': ''})
    check(name_outputs(c.req('/')[2])['header logo text'] == 'New Site', 'cleared override follows site name again')

    print('[5] Sitemap')
    # A draft and a scheduled tutorial must never be listed; a Persian-slug tutorial must.
    def new_tutorial(title, slug, status, when):
        st, _, page, _ = c.req('/admin/tutorials/new')
        f = form(page, '/admin/tutorials/save')
        d = dict(f.fields)
        d.update({'title': title, 'slug': slug, 'content': '<p>متن</p>', 'status': status, 'published_at': when})
        st, _, page, _ = c.req('/admin/tutorials/save', d)
        return 'با موفقیت ذخیره شد' in page
    now = datetime.now()
    check(new_tutorial('آموزش فارسی', 'آموزش-فارسی', 'published', (now - timedelta(hours=26)).strftime('%Y-%m-%dT%H:%M')), 'create Persian-slug tutorial')
    check(new_tutorial('پیش‌نویس', 'draft-only', 'draft', (now - timedelta(hours=26)).strftime('%Y-%m-%dT%H:%M')), 'create draft tutorial')
    check(new_tutorial('زمان‌بندی', 'scheduled-later', 'published', (now + timedelta(days=30)).strftime('%Y-%m-%dT%H:%M')), 'create scheduled tutorial')

    st, headers, xml, _ = c.req('/sitemap.xml')
    check(st == 200, 'HTTP 200')
    check((headers.get('Content-Type') or '').startswith('application/xml'), f'Content-Type {headers.get("Content-Type")!r}')
    check(xml.startswith('<?xml version="1.0" encoding="UTF-8"?>'), 'XML declaration with UTF-8')
    try:
        root = ET.fromstring(xml.encode('utf-8'))
        ok = True
    except ET.ParseError as e:
        root, ok = None, False
        print('   ', e)
    check(ok, 'well-formed XML')
    ns = '{http://www.sitemaps.org/schemas/sitemap/0.9}'
    check(root is not None and root.tag == ns + 'urlset', 'root <urlset> in sitemaps.org 0.9 namespace')
    urls = [(u.findtext(ns + 'loc'), u.findtext(ns + 'lastmod')) for u in root.findall(ns + 'url')] if root is not None else []
    locs = [l for l, _ in urls]
    host = urllib.parse.urlsplit(base).netloc
    check(0 < len(urls) <= 50000, f'{len(urls)} URLs (1–50000)')
    check(all(urllib.parse.urlsplit(l).netloc == host and l.startswith(('http://', 'https://')) for l in locs), 'absolute URLs on the site host')
    check(len(set(locs)) == len(locs), 'no duplicate URLs')
    check(all(re.fullmatch(r'[\x21-\x7e]+', l) for l in locs), 'all URLs ASCII / percent-encoded')
    w3c = re.compile(r'^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}:\d{2}([+-]\d{2}:\d{2}|Z))?$')
    check(all(m is None or w3c.match(m) for _, m in urls), 'lastmod values are W3C datetime')
    check(sum(1 for _, m in urls if m) >= len(urls) - 1, f'lastmod present ({sum(1 for _, m in urls if m)}/{len(urls)})')
    path = lambda p: base + p
    for p in ['/', '/download', '/tutorials', '/games', '/about', '/privacy', '/terms',
              '/tutorials/install-pingto', '/tutorials/category/getting-started', '/games/valorant',
              '/tutorials/' + urllib.parse.quote('آموزش-فارسی')]:
        check(path(p) in locs, f'includes {urllib.parse.unquote(p)}')
    paths = [urllib.parse.urlsplit(l).path for l in locs]
    prefix = urllib.parse.urlsplit(base).path.rstrip('/')
    for bad in ['/admin', '/install']:
        check(not any(p == prefix + bad or p.startswith(prefix + bad + '/') for p in paths), f'excludes {bad} routes')
    for bad in ['draft-only', 'scheduled-later', '/tutorials/category/troubleshooting']:
        check(not any(bad in l for l in locs), f'excludes {bad}')
    persian = path('/tutorials/' + urllib.parse.quote('آموزش-فارسی'))
    check(c.req(persian)[0] == 200, 'Persian URL from sitemap resolves (200)')
    check(c.req('/tutorials/draft-only')[0] == 404 and c.req('/tutorials/scheduled-later')[0] == 404, 'draft/scheduled tutorials are not public (404)')
    st, _, xml2, _ = c.req('/sitemap.xml')
    check(xml2 == xml, 'served consistently from cache')
    st, _, page, _ = c.req('/admin/pages/new')
    d = dict(form(page, '/admin/pages/save').fields)
    d.update({'title': 'تماس', 'slug': 'تماس-با-ما', 'content': '<p>x</p>', 'status': 'published'})
    c.req('/admin/pages/save', d)
    st, _, xml3, _ = c.req('/sitemap.xml')
    check(base + '/' + urllib.parse.quote('تماس-با-ما') in xml3, 'new page appears in sitemap right after saving (cache invalidated)')

    print('[6] robots.txt')
    st, headers, robots, _ = c.req('/robots.txt')
    check(st == 200 and (headers.get('Content-Type') or '').startswith('text/plain'), 'HTTP 200 text/plain')
    check(f'Sitemap: {base}/sitemap.xml' in robots, 'Sitemap line with absolute URL')
    check('Disallow: ' + urllib.parse.urlsplit(base).path.rstrip('/') + '/admin/' in robots, 'admin disallowed')

    print(f'\n{PASS} passed, {FAIL} failed')
    sys.exit(1 if FAIL else 0)


if __name__ == '__main__':
    main()
