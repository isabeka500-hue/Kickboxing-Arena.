#!/usr/bin/env bash
# Local APK build. Needs: Node 20+, JDK 17, Android SDK (Android Studio installs it). Set ANDROID_HOME if Gradle cannot find the SDK.
set -euo pipefail
cd "$(dirname "$0")/.."
npm install --no-audit --no-fund
npm run build
[ -d android/app ] || npx cap add android
node android/prepare.mjs
npx -y @capacitor/assets generate --android --assetPath assets || echo "(icons step skipped)"
npx cap sync android
(cd android && chmod +x gradlew && ./gradlew assembleDebug)
echo "APK: android/app/build/outputs/apk/debug/app-debug.apk"
