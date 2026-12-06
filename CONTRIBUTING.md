# Contributing to Daftar (دفتر کار)

Thank you for your interest in contributing! This document explains how to work with the repository.

## Code of Conduct

- Be respectful and constructive
- Persian and English are both welcome in issues and discussions

## How to Contribute

### 1. Fork the Repository

Click **Fork** on https://github.com/Tigerir43/DaftarKar to create your own copy.

### 2. Clone Your Fork

```bash
git clone https://github.com/<your-username>/DaftarKar.git
cd DaftarKar
```

### 3. Keep the Remote in Sync

```bash
git remote add upstream https://github.com/Tigerir43/DaftarKar.git
git fetch upstream
```

### 4. Create a Branch

```bash
git checkout -b feature/my-improvement
# or
git checkout -b fix/bug-description
```

Branch naming:
- `feature/` — new features
- `fix/` — bug fixes
- `docs/` — documentation only
- `refactor/` — code changes that neither fix bugs nor add features
- `chore/` — build, CI, dependencies

### 5. Make Your Changes

```bash
cd daftar
npm ci
npm run typecheck
npm run lint
npm test
```

Ensure all checks pass before committing.

### 6. Commit

```bash
git add <files>
git commit -m "feat: add ..."
```

Follow [Conventional Commits](https://www.conventionalcommits.org/):
- `feat:` — new feature
- `fix:` — bug fix
- `docs:` — documentation
- `refactor:` — code change
- `test:` — tests
- `chore:` — build/tooling

### 7. Push and Open a Pull Request

```bash
git push origin feature/my-improvement
```

Then open a PR on GitHub against the `main` branch of `Tigerir43/DaftarKar`.

## Development Notes

- The app lives entirely inside `daftar/`. The top level contains CI workflows and documentation only.
- UI is Persian / RTL — test with RTL direction.
- Money is stored as integer تومان. Dates are ISO `YYYY-MM-DD`, displayed in Jalali.
- The platform abstraction layer is `daftar/src/platform/`. Don't let UI code check the platform directly.

## Areas That Need Help

- Additional E2E test coverage
- Accessibility improvements
- Performance optimization for large datasets
- Documentation translations
- Android-specific improvements

## Questions?

Open an issue for discussion before starting large changes.
