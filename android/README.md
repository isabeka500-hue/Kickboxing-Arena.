# Android (Capacitor)

Папка `android/` содержит всё, что нужно, чтобы получить настоящий проект и APK. Сам Gradle-проект генерирует
команда `npx cap add android` (для этого нужен интернет), потом `prepare.mjs` включает горизонтальную ориентацию,
полноэкранный режим (immersive) и вибрацию. Паузу/возобновление обрабатывает `@capacitor/app` (см. `src/game/game.ts`).

## Способ 1 — без установки чего-либо (через GitHub)
1. В репозитории откройте **Actions → Build Android APK (debug) → Run workflow**.
2. Через 5–10 минут внизу страницы запуска, в разделе **Artifacts**, скачайте `kickboxing-arena-debug-apk` (внутри `app-debug.apk`).
3. Установите APK на телефон (разрешите «Установку из неизвестных источников»).

> Файл `.github/workflows/android.yml` должен быть в репозитории (см. `docs/GITHUB.md`, шаг 4).

## Способ 2 — на своём компьютере
Нужны: Node 20+, JDK 17, Android Studio (SDK).
```bash
npm install
bash android/build-apk.sh
# APK: android/app/build/outputs/apk/debug/app-debug.apk
```
Или откройте `android/` в Android Studio после `npx cap add android` + `node android/prepare.mjs` + `npx cap sync android`
и выберите **Build → Build APK(s)**.

## Это debug-APK
Он подписан debug-ключом: годится для установки и тестов. Для Google Play нужен release-билд со своим ключом.
