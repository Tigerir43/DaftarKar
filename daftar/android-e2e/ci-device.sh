#!/usr/bin/env bash
# Runs everything that needs a device, in order, and always leaves the device log behind:
#   1. the release APK smoke test (install, launch, permissions, not debuggable)
#   2. the full suite against the debuggable APK
#
#   bash android-e2e/ci-device.sh <release-or-test-signed.apk> <debug.apk>
set -uo pipefail

RELEASE_APK="${1:?usage: ci-device.sh <release apk> <debug apk>}"
DEBUG_APK="${2:?usage: ci-device.sh <release apk> <debug apk>}"
OUT="$(dirname "$0")/results"
mkdir -p "$OUT"

status=0
adb logcat -c || true

bash "$(dirname "$0")/release-smoke.sh" "$RELEASE_APK" 2>&1 | tee "$OUT/release-smoke.log"
[ "${PIPESTATUS[0]}" -eq 0 ] || status=1
adb logcat -d > "$OUT/logcat-release-smoke.txt" 2>/dev/null || true

if [ "$status" -eq 0 ]; then
  adb logcat -c || true
  DAFTAR_APK="$DEBUG_APK" npm run test:android 2>&1 | tee "$OUT/device-suite.log"
  [ "${PIPESTATUS[0]}" -eq 0 ] || status=1
  adb logcat -d > "$OUT/logcat-device-suite.txt" 2>/dev/null || true
  adb logcat -d -b crash > "$OUT/logcat-crash.txt" 2>/dev/null || true
else
  echo "::error::release smoke test failed; the device suite was not run"
fi

exit "$status"
