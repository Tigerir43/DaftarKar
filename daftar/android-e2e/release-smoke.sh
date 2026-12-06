#!/usr/bin/env bash
# Installs the *release* APK on the connected device/emulator and checks what can be checked from outside
# the app (a release build does not expose its WebView to DevTools): it installs, starts, shows the
# dashboard, does not crash, is not debuggable and does not hold the INTERNET permission.
#
#   bash android-e2e/release-smoke.sh android-release/Daftar-1.1.0-android.apk
set -euo pipefail

APK="${1:?usage: release-smoke.sh <apk>}"
PKG="${DAFTAR_ANDROID_PACKAGE:-ir.daftar.mobile}"
OUT="$(dirname "$0")/results"
mkdir -p "$OUT"

echo "Installing $APK"
adb uninstall "$PKG" >/dev/null 2>&1 || true
adb install "$APK"
adb logcat -c
adb shell monkey -p "$PKG" -c android.intent.category.LAUNCHER 1 >/dev/null

# The dashboard as the accessibility layer reports it — proof that the page really rendered,
# with every asset served from inside the APK.
shown=0
for _ in $(seq 1 60); do
  adb shell uiautomator dump /sdcard/daftar-window.xml >/dev/null 2>&1 || true
  if adb exec-out cat /sdcard/daftar-window.xml 2>/dev/null | grep -q 'داشبورد'; then shown=1; break; fi
  sleep 2
done
adb exec-out screencap -p > "$OUT/0-release-launch.png"
if [ "$shown" != 1 ]; then
  echo "::error::the release app did not show the dashboard"
  adb logcat -d | tail -n 200
  exit 1
fi
echo "Dashboard is on screen."

if adb logcat -d -b crash | grep -q "$PKG"; then
  echo "::error::the release app crashed"
  adb logcat -d -b crash
  exit 1
fi

granted="$(adb shell dumpsys package "$PKG")"
if echo "$granted" | grep -E 'pkgFlags=|flags=\[' | grep -q 'DEBUGGABLE'; then
  echo "::error::the release build is installed as a debuggable app"
  exit 1
fi
# On a normal (user) system image a non-debuggable app must not expose its WebView to DevTools.
# Emulator images are "userdebug" builds, where Android opens WebView debugging for every app,
# so the socket proves nothing there.
if [ "$(adb shell getprop ro.debuggable | tr -d '\r')" != "1" ]; then
  pid="$(adb shell pidof "$PKG" | tr -d '\r')"
  if adb shell cat /proc/net/unix | grep -q "webview_devtools_remote_${pid}"; then
    echo "::error::the release build exposes WebView debugging"
    exit 1
  fi
fi

if echo "$granted" | grep -q 'android.permission.INTERNET'; then
  echo "::error::the release app holds the INTERNET permission"
  exit 1
fi
echo "Requested permissions:"
echo "$granted" | sed -n '/requested permissions:/,/install permissions:/p' | grep 'android.permission' || true

# survives being killed and started again
adb shell am force-stop "$PKG"
adb shell monkey -p "$PKG" -c android.intent.category.LAUNCHER 1 >/dev/null
sleep 8
adb shell pidof "$PKG" >/dev/null || { echo "::error::the release app did not start again"; exit 1; }

adb uninstall "$PKG" >/dev/null
echo "Release smoke test passed."
