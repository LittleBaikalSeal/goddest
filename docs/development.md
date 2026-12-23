# Локальная разработка

Все команды выполняются из корня одной рабочей копии. Нужны Node.js 24, npm 11, Docker Engine и Compose v2 с поддержкой secrets из окружения. Для видео на хосте нужны FFmpeg и FFprobe. Для браузерных проверок нужен Chromium для установленной версии Playwright.

## Действующее окружение

Проект Compose называется `goddess-dev`. Имя привязано к томам `goddess-dev_pgdata` и `goddess-dev_miniodata`. Данные PostgreSQL и объекты MinIO образуют единый комплект. Смена имени проекта может создать пустые тома. Существующие пароли при повторном запуске не генерировать.

| Компонент | Адрес на хосте | Настройки |
| --- | --- | --- |
| PostgreSQL | `127.0.0.1:55532` | `LOCAL_PG_PORT` и `PGPORT` |
| MinIO S3 | `127.0.0.1:59001` | `LOCAL_MINIO_PORT` и `MINIO_PORT` |
| Express | `127.0.0.1:3001` | `backend/.env` |
| Vite | `127.0.0.1:5173` | `frontend/.env.local` |

Перед запуском проверьте занятые порты, активные процессы, имя проекта и тома. Не запускайте второй экземпляр backend. Полный вывод `docker compose config` может раскрыть секреты.

```sh
docker compose ls -a
docker compose -f compose.yaml -f compose.local.yaml ps -a
docker volume inspect goddess-dev_pgdata goddess-dev_miniodata --format '{{.Name}}'
ss -ltn | grep -E ':(3001|5173|55532|59001) '
```

Если томов нет, остановитесь и проверьте контекст Docker. Для новой установки используйте отдельную процедуру ниже.

## Запуск с существующими данными

Достаточно запустить PostgreSQL и MinIO. Команда не запускает миграции, настройку бакета и приложение в контейнере. Если оба сервиса уже healthy, переходите к запуску Node.

```sh
docker compose -p goddess-dev -f compose.yaml -f compose.local.yaml up -d --wait --no-deps --no-build postgres minio
```

Корневой `.env` задаёт имя проекта, порты и секреты Compose. В `backend/.env.local` находятся только параметры подключения для роли приложения. Вне production Express подхватывает их автоматически, если в окружении и `backend/.env` не переопределены `PGHOST`, `DATABASE_URL`, `DATABASE_URL_FILE` или `MINIO_ENDPOINT`. Переменные оболочки имеют приоритет. Не смешивайте настройки разных комплектов данных.

Для локального процесса в `backend/.env` используются следующие параметры.

```dotenv
NODE_ENV=development
ADMIN_DEV_MODE=1
HOST=127.0.0.1
PORT=3001
REVIEWS_IMPORT_HOURS=0
MEDIA_TMP_DIR=/tmp/goddess-dev-media
DEV_PAUSE_MEDIA_CLEANUP=1
```

Каталог временных медиа должен принадлежать этому процессу и иметь права 0700. При `DEV_PAUSE_MEDIA_CLEANUP=1` в режиме разработки с dev-авторизацией пропускаются стартовая и ежечасная очистки просроченных и бесхозных файлов. Это сохраняет непривязанные материалы. Они занимают место, пока очистка приостановлена. Перед её возобновлением проверьте сроки и привязки. Без флага при старте возможны удаления. На production флаг не действует.

В `frontend/.env.local` используются `DEV_PORT=5173`, `DEV_API_TARGET=http://127.0.0.1:3001`, `DEV_LOCAL_ONLY=1`. Запустите в разных терминалах по одной команде.

```sh
npm --prefix backend run dev
npm --prefix frontend run dev
```

Откройте [сайт](http://127.0.0.1:5173/) и [админку](http://127.0.0.1:5173/admin/). Dev-авторизация разрешена только на loopback. Не подключайте туннель, Telegram polling, реальную доставку и автоматический импорт отзывов. Ссылки записи ведут во внешний сервис клиники.

```sh
curl -fsS http://127.0.0.1:3001/health
curl -fsS http://127.0.0.1:3001/ready
curl -fsS http://127.0.0.1:5173/api/v1/catalogue -o /dev/null
```

Ожидайте HTTP 200 и состояния `ok`, `ready`. При 503 проверьте настройки, оба сервиса, доступ к бакету и соответствие миграций. Не запускайте миграции вслепую. Для остановки завершите оба процесса Node через Ctrl+C. При необходимости остановите инфраструктуру без удаления данных.

```sh
docker compose -p goddess-dev -f compose.yaml -f compose.local.yaml stop postgres minio
```

## Только для новой пустой установки

1. Установите зависимости по lock-файлам через `npm --prefix backend ci` и `npm --prefix frontend ci`.
2. В отдельном пустом окружении создайте корневой `.env` скриптом `./docker/create-env.sh`. Убедитесь, что имя проекта и порты свободны. Для схемы выше задайте `COMPOSE_PROJECT_NAME=goddess-dev`, `LOCAL_PG_PORT=55532`, `LOCAL_MINIO_PORT=59001`, `APP_IMAGE=goddess:dev`. Если уже существуют одноимённые тома, выберите другое имя для новой установки.
3. Подготовьте образы и выполните первичную настройку по [инструкции backend](../backend/OPERATIONS.md#локальная-разработка-и-перенос-филиалов). Тег сборки приложения должен совпадать с `APP_IMAGE`. Запустите `node backend/scripts/local-infrastructure.mjs` один раз для создания `backend/.env.local`.
4. Подготовьте локальные файлы Node и Vite по параметрам выше. Храните секреты вне Git с правами 0600. Новая установка не содержит контента демонстрационной версии. Восстановление проводят только в отдельном пустом проекте по [регламенту](../backend/OPERATIONS.md#восстановление).

## Проверки и демонстрация

```sh
npm --prefix backend run typecheck
npm --prefix backend run build
npm --prefix backend test
npm --prefix frontend run build
npm --prefix frontend run lint
npm --prefix frontend run tokens:check
git diff --check
```

Проверяйте публичные страницы на desktop и mobile, вход в админку и загрузку медиа. Для тестов с записью, включая `test:ui`, обязательны отдельные PostgreSQL и MinIO в изолированном тестовом проекте. Не задавайте `TEST_ISOLATED=yes` для рабочего окружения. См. [интеграционные проверки](../backend/OPERATIONS.md#интеграционные-проверки).

Для [GitHub Pages](../tools/pages/README.md) запустите `bash tools/pages/build` при доступном локальном API. Скрипт проверяет статическую версию в `tools/pages/dist/`. Публикация выполняется отдельно, только по явному поручению. Публичный сайт не зависит от доступности локального API после экспорта.
