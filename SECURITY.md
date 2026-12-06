# Security Policy

## Reporting a Vulnerability

If you discover a security vulnerability in Daftar (دفتر کار), please report it **privately** so it can be fixed before public disclosure.

**Do not open a public GitHub issue for security vulnerabilities.**

### How to Report

Send an email to the maintainer with:
- A description of the vulnerability
- Steps to reproduce
- Potential impact
- Suggested fix (if any)

The maintainer will acknowledge receipt within 48 hours and provide a timeline for a fix.

## Scope

This policy covers:
- The Daftar application source code in this repository
- The build and CI configuration
- The Android and Windows desktop distributions

Out of scope:
- Third-party dependencies (report to their respective maintainers)
- Issues in already-disclosed public reports

## Security Notes

- Daftar is a **local-first** app — business data never leaves the device under normal operation.
- No cloud accounts, no login, no server-side processing.
- Backup files contain unencrypted business data — treat them like any sensitive document.
- The Android app requests only the `POST_NOTIFICATIONS` permission. No `INTERNET`, no storage access.
