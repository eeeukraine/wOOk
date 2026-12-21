# Деплой Levora на Render

В проект добавлен Blueprint `render.yaml`: он создаёт три ресурса — PostgreSQL, Django API и статический React/Vite сайт.

## Перед деплоем

1. Убедитесь, что актуальный проект отправлен в GitHub (`git status`, затем `git push`).
2. Скопируйте эти файлы поверх одноимённых файлов проекта и добавьте `render.yaml` в корень:
   - `backend/config/settings.py`
   - `backend/config/urls.py`
   - `backend/requirements.txt`
   - `backend/build.sh`
   - `render.yaml`
3. Проверьте `git diff`, затем выполните:

```bash
git add render.yaml backend/config/settings.py backend/config/urls.py backend/requirements.txt backend/build.sh
git commit -m "Prepare Levora for Render deployment"
git push
```

## Создание ресурсов

1. Откройте https://dashboard.render.com/blueprints.
2. Нажмите **New Blueprint Instance**.
3. Подключите GitHub-репозиторий `open-campus`.
4. Выберите ветку `main` и подтвердите применение Blueprint.
5. Render создаст `levora-db`, `levora-api` и `levora-site`.
6. Дождитесь успешных статусов. Проверьте `https://levora-api.onrender.com/api/health/` и `https://levora-site.onrender.com`.

Если Render сообщит, что имена `levora-api` или `levora-site` уже заняты, поменяйте их в `render.yaml`. После этого синхронно измените `DJANGO_ALLOWED_HOSTS`, `CORS_ALLOWED_ORIGINS`, `CSRF_TRUSTED_ORIGINS` и `VITE_API_URL` на фактические адреса, которые покажет Render.

## Первичное наполнение

После успешного создания базы откройте страницу Render Postgres → **Connect** → скопируйте **External Database URL**. В Windows PowerShell, из папки `backend` с активным `.venv`, выполните (подставьте свой URL, не публикуйте его):

```powershell
$env:DATABASE_URL = "ВСТАВЬТЕ_EXTERNAL_DATABASE_URL"
$env:DATABASE_SSL_REQUIRE = "true"
python manage.py migrate
python manage.py seed_demo
Remove-Item Env:DATABASE_URL
Remove-Item Env:DATABASE_SSL_REQUIRE
```

Внешний URL нужен только для разового заполнения базы с вашего компьютера; само приложение использует внутренний URL Render. Не запускайте демо-наполнение в реальной базе пользователей: команда создаёт тестовые аккаунты с известными паролями.

## Файлы и загруженные работы

Текущая конфигурация задаёт `MEDIA_ROOT=/tmp/levora-media` и включает прямую раздачу `/media/`, чтобы демонстрационные обложки и файлы открывались. На бесплатном Render filesystem временный: загруженные файлы потеряются при перезапуске/сне/новом деплое. Кроме того, прямые media URL доступны всем, у кого есть ссылка. Не загружайте конфиденциальные работы студентов.

Для сохранения загрузок:

- переведите Django Web Service на платный план;
- добавьте Persistent Disk с mount path `/var/data`;
- установите переменную `MEDIA_ROOT=/var/data`;
- оставьте `SERVE_MEDIA=true` только для публичных обложек. Для работ студентов до реального использования нужно сделать защищённую выдачу файлов через проверку прав или приватное object storage.

## Персистентные загрузки

Сейчас Blueprint использует временную директорию для media-файлов, чтобы бесплатный demo deploy мог открывать загруженные обложки и вложения до перезапуска. Для сохранения файлов включите платный план backend, прикрепите Persistent Disk с mount path `/var/data`, затем задайте `MEDIA_ROOT=/var/data` в переменных окружения API-сервиса и сделайте redeploy. Прямая раздача `/media/` публична по ссылке: не храните там конфиденциальные работы учащихся до реализации защищённого download endpoint.

## Важные ограничения Free

- Бесплатный Web Service засыпает после 15 минут без входящих запросов и может просыпаться около минуты.
- Бесплатная PostgreSQL база ограничена 1 GB и истекает через 30 дней; её нужно заранее обновить до платного плана или экспортировать данные.
- Бесплатный сервис не имеет Persistent Disk, поэтому media uploads не сохраняются.

Для постоянного использования выберите платные планы backend и PostgreSQL, подключите persistent disk/объектное хранилище и настройте резервные копии.
