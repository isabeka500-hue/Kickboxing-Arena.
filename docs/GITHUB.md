# Загрузка на GitHub (и автопубликация игры)

GitHub **не распаковывает** ZIP сам, поэтому используется маленький трюк: в репозиторий кладётся один файл-workflow и сам ZIP — GitHub Actions распакует, соберёт и опубликует.

1. Создайте репозиторий (github.com → New repository), ветка `main`.
2. **Add file → Create new file**, имя: `.github/workflows/deploy.yml` — вставьте содержимое файла `deploy.yml` (лежит рядом с ZIP) → **Commit**.
3. **Add file → Upload files** → перетащите `Kickboxing-Arena.zip` → **Commit**.
4. (По желанию, для APK) повторите шаг 2 для `android.yml` с именем `.github/workflows/android.yml`.
5. **Settings → Pages → Source: GitHub Actions** (один раз).
6. Вкладка **Actions**: дождитесь зелёной галочки «Build and deploy to GitHub Pages» (3–6 мин).
7. Ссылка на игру: `https://<ваш-логин>.github.io/<имя-репозитория>/`

Если ZIP был распакован вручную и все файлы загружены/запушены через git — workflow просто соберёт проект при каждом push.
