# دفتر کار — Daftar

**سیستم مدیریت کسب‌وکار شخصی، فارسی و راست‌به‌چپ، محلی و آفلاین.**
حسابداری، جریان نقدی، مطالبات و بدهی‌ها، اقساط، مشتریان و سرنخ‌ها، پیگیری‌ها، پروژه‌ها، تسک‌ها، تقویم،
رشد کسب‌وکار، تبلیغات، ایده‌ها، ابزارهای هوش مصنوعی، یادداشت‌ها، گزارش‌ها و پشتیبان‌گیری — همه در یک برنامه
برای یک نفر، بدون ثبت‌نام و ورود.

---

A local‑first, single‑user business management app for a Persian‑speaking freelancer / small business owner.
It opens straight to the dashboard (no login, no accounts), stores everything in the browser's IndexedDB, and
works offline after the first load (PWA).

## Quick start

```bash
cd daftar
npm install
npm run dev          # http://localhost:5173
npm run build        # type-check + production build into dist/
npm run preview      # serve the production build
```

The first run starts with an empty database (default categories, lead sources and two starter accounts).
To explore with realistic sample data, use **«مشاهده نسخه نمایشی»** on the dashboard or
*تنظیمات ← داده‌ها*. Demo data lives in a **separate database** (`daftar-demo`), so it never mixes with real data;
it can be reset at any time.

Deploy `dist/` to any static host. Because routes use clean URLs (`/finance/transactions`), configure the host to
fall back to `index.html` for unknown paths (the service worker also does this once installed).

## Tests

```bash
npm test             # unit + integration + component tests (Vitest, fake-indexeddb)
npm run test:e2e     # Playwright end-to-end, desktop and mobile (builds & serves the app)
npm run test:android # the Android app on a connected emulator (see docs/ANDROID.md)
```

* **Unit / integration (62 tests)** — Jalali conversion (round‑trips 8 years of days), date ranges, money parsing
  and formatting, integer installment splitting, recurrence; finance (income/expense/transfer, balances, soft delete
  & restore, edits), receivables/payables (partial & full payments, overpayment protection), installments
  (generation, status, structural‑edit protection, cancellation, reminder roll‑forward), CRM (lead creation,
  conversion, "no follow‑up needed", follow‑up completion/snooze), projects (deadline math, urgency ordering,
  progress from tasks, timeline, project ↔ finance, revenue vs. estimated profit), recurring growth activities
  (occurrence generation, late completion → missed occurrences, undo), advertising metrics (never invents CPL/CPC),
  reports, recycle bin, and backup (export → validate → replace/merge restore → undo snapshot, malformed files,
  dangling references).
* **End‑to‑end (10 tests)** — every route renders without runtime errors, no login, RTL + Vazirmatn, finance flows
  keep dashboard numbers consistent, lead → customer conversion, global search, kanban, one‑click growth
  completion, backup → wipe → restore, delete → recycle bin → restore, mobile bottom nav / FAB / no horizontal
  overflow.

In the Claude Code cloud environment Playwright uses the pre‑installed Chromium automatically; elsewhere run
`npx playwright install chromium` once.

## Windows desktop app

The same app is packaged as a native Windows program with [Tauri 2](https://tauri.app) (`src-tauri/`):
`daftar.exe` in a WebView2 window titled «دفتر کار», installed per user by an NSIS installer with desktop and
Start‑menu shortcuts and an uninstall entry. No browser is involved.

```bash
npm run desktop:build   # on Windows, with Rust + the Tauri prerequisites installed
# → src-tauri/target/release/bundle/nsis/دفتر کار_1.0.0_x64-setup.exe
```

The GitHub Actions workflow (`.github/workflows/daftar.yml`) builds the installer on `windows-latest`, installs it
silently, checks the shortcuts and uninstall entry, runs the packaged‑app tests (`desktop-e2e/`: launch, data kept
after closing/reopening and after re‑installing, backup export + wipe + restore) and uploads
`Daftar Setup <version>.exe` with its SHA256 checksum as the `daftar-windows-installer` artifact.

* **Data** lives in WebView2's IndexedDB inside the user profile:
  `%LOCALAPPDATA%\ir.daftar.desktop\EBWebView\` — never in the install folder, so updates and re‑installs keep it.
  Uninstalling keeps it too unless "delete app data" is ticked in the uninstaller.
* **Backups** are saved with the native Windows «Save as» dialog; restore uses the normal file picker.
* A second launch focuses the already‑open window (one window per database).

## Android app

The same app also ships as an Android application («دفتر کار», package `ir.daftar.mobile`, Android 7.0+) built
with Tauri 2 for Android — the React app, domain logic and IndexedDB database are shared, not copied.
Full guide in Persian (install, backup, notifications, build, signing, limitations): **[docs/ANDROID.md](docs/ANDROID.md)**.

```bash
npm run android:build     # needs JDK 17, the Android SDK + NDK and the Rust Android targets
npm run android:collect   # → android-release/Daftar-<version>-android.apk + .sha256
```

* **Platform layer** — `src/platform/` (`env`, `files`, `notifications`, `lifecycle`) is the only place that knows
  whether the app runs in a browser, on Windows or on Android.
* **Notifications** — due dates, instalments, follow‑ups, deadlines and reminders are scheduled through the system
  (AlarmManager) so they arrive while the app is closed, and are reconciled with the database on every launch and
  data change (`src/domain/notificationPlan.ts`). No exact‑alarm permission: delivery can be a few minutes late.
* **Files** — backups and CSV exports are written through the system document picker (Storage Access Framework);
  the app holds no storage permission and no `INTERNET` permission.
* **Identity and versioning** — `src-tauri/tauri.android.conf.json` overrides the identifier (`ir.daftar.mobile`) and
  version (`1.1.2`) for Android only; the Windows app keeps `ir.daftar.desktop` and `1.0.0` from `tauri.conf.json`.
* **CI** — `.github/workflows/daftar-android.yml` builds the APK, checks its identity and permissions, and runs
  `android-e2e/` on an emulator. Windows and Android data are separate; moving between them is done with a backup file.

## Architecture

| Layer | Location | Notes |
|---|---|---|
| Database | `src/db/` | Dexie (IndexedDB) with a versioned relational schema: `accounts`, `transactions`, `categories`, `obligations` (receivables/payables), `installment_plans`, `installments`, `customers`, `leads`, `interactions`, `follow_ups`, `projects`, `tasks`, `reminders`, `growth_activities`, `growth_occurrences`, `growth_goals`, `advertising_channels`, `advertising_campaigns`, `ideas`, `ai_tools`, `notes`, `activity_log`, `app_settings`, … Every foreign key column is indexed; unique indexes on account/channel names and `[kind+name]` for categories. |
| Services | `src/services/` | All writes. Validation with Persian error messages, referential integrity checks (`requireRef`), multi‑table Dexie transactions, activity logging, soft delete / restore / purge with reference detachment, backup import/export (zod‑validated). |
| Domain | `src/domain/` | Pure, deterministic calculations shared by every screen: balances, obligation & installment status, project finance/progress/urgency, attention/priority engine (with human‑readable reasons), growth stats, marketing metrics, reports, calendar events, search. |
| Store | `src/store/` | Each table is mirrored in memory via Dexie `liveQuery`, so any write anywhere updates all screens immediately and all numbers come from the same data. |
| UI | `src/components`, `src/pages` | React 19 + React Router 7 (lazy‑loaded pages), Tailwind CSS 4 with light/dark design tokens, Radix primitives for accessible dialogs/menus/tabs, hand‑built SVG charts, Sonner toasts. |

**Money** is stored as integer تومان (validated safe integers, never floats); installment amounts are split so they
always sum exactly to the total. **Dates** are stored as ISO `YYYY-MM-DD` (Gregorian) and displayed in the Jalali
calendar; the Jalali algorithm is implemented in `src/lib/jalali.ts` and fully tested.

Balances, paid amounts and remaining amounts are *derived* from transactions (never stored twice), so deleting,
restoring or editing a payment automatically corrects every summary.

**Future sync:** ids are UUIDs, all rows carry `createdAt`/`updatedAt` (+ `deletedAt` tombstones), and all writes go
through the service layer — a sync backend can be added behind the services without touching the UI.

## Privacy & safety

* No network calls for business data; the font is bundled locally. External links open with
  `noopener noreferrer` and the page sends no referrer.
* Imported backups are schema‑validated, dangling references are detached, and a restorable snapshot of the current
  data is taken before every restore or wipe.
* Destructive actions ask for confirmation; important records go to a recycle bin (*تنظیمات ← سطل بازیافت*).
  Accounts with history cannot be deleted (only deactivated).
* CSV exports neutralise spreadsheet formula injection.

## Keyboard shortcuts

| Key | Action |
|---|---|
| `/` or `Ctrl/⌘ + K` | Global search |
| `N` | Quick add |
| `I` / `E` | New income / expense |
| `T` / `P` / `L` / `R` | New task / project / lead / reminder |
| `Ctrl/⌘ + Enter` | Save the open form |

Shortcuts also work with the Persian keyboard layout.
