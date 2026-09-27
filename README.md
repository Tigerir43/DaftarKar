# Pingto — standalone PHP edition

Conversion of the **Pingto** WordPress theme into a standalone, dependency-free
PHP 8.2 website with a secure Persian RTL admin panel, built for shared cPanel
hosting (200 MB, PHP 8.2, MySQL/MariaDB, Apache).

| Path | Contents |
|------|----------|
| `pingto-standalone/` | Application source — exactly what goes into `public_html` |
| `dist/pingto-standalone.zip` | Ready-to-upload package (extract in `public_html`, open `/install`) |
| `tools/build.php` | Minifies CSS/JS and rebuilds the zip: `php tools/build.php --zip` |

Full documentation (installation, admin panel, security, performance, SEO,
backup/restore, troubleshooting): [`pingto-standalone/README.md`](pingto-standalone/README.md).

Developed by [Sora Digital](https://soradigital.ir).
