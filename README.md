> **New:** [`daftar/`](daftar/README.md) — «دفتر کار», a local-first Persian RTL personal business management app
> (finance, CRM, projects, tasks, growth, reports). See its README for setup and tests.

# Pingto — standalone PHP edition

Conversion of the **Pingto** WordPress theme into a standalone, dependency-free
PHP 8.2 website with a secure Persian RTL admin panel, built for shared cPanel
hosting (200 MB, PHP 8.2, MySQL/MariaDB, Apache).

| Path | Contents |
|------|----------|
| `pingto-standalone/` | Application source — exactly what goes into `public_html` |
| `dist/pingto-standalone.zip` | Ready-to-upload package (extract in `public_html`, open `/install`) |
| `tools/build.php` | Minifies CSS/JS and rebuilds the zip: `php tools/build.php --zip` |
| `tools/tests/regression.py` | End-to-end regression suite (install → rename site → sitemap/robots), stdlib only |
| `tools/browser-tests/` | Installer visibility checks in Firefox / ESR / Edge with EasyList filtering |

Run the regression suite against a fresh (not installed) copy:

```bash
python3 tools/tests/regression.py --url http://localhost:8082 \
  --db-host 127.0.0.1 --db-name cp_pingto --db-user cp_pingto --db-pass 'secret'
```

Full documentation (installation, admin panel, security, performance, SEO,
backup/restore, troubleshooting): [`pingto-standalone/README.md`](pingto-standalone/README.md).

Developed by [Sora Digital](https://soradigital.ir).
