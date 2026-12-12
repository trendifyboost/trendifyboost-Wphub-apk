#!/usr/bin/env bash
set -euo pipefail

if ! command -v gradle >/dev/null 2>&1; then
  echo "Gradle not found in PATH. Install Gradle 8.7+ or open this folder in Android Studio."
  exit 1
fi

echo "Building FamilyGuard Companion Debug APK..."
gradle assembleDebug --stacktrace
echo "APK built successfully: app/build/outputs/apk/debug/app-debug.apk"
