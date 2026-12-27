# Богиня

[Журналы, мониторинг и технические уведомления](docs/monitoring.md)

Сайт центра косметологии по макету Figma и Telegram Mini App для управления работами, контактами и отзывами. Frontend — React, TypeScript, Vite и Tailwind CSS; backend — Express и Telegram-бот на grammY.

## Требования

- Node.js 24.x и npm 11.x. Проверено на Node.js 24.22.3 и npm 11.19.1.
- Git.
- Для рабочего Telegram-режима: токен бота, числовые Telegram ID администраторов и публичный HTTPS-домен.

Основные данные размещены в PostgreSQL, изображения и видео — в приватном MinIO. Поддерживайте один экземпляр backend. Запись на приём ведёт во внешний сервис клиники.

## Локальная разработка

[Окружение разработки](docs/development.md) описывает запуск существующего проекта `goddess-dev`, настройку новой установки, параметры безопасности и проверки. В текущей копии запускайте по одному процессу в отдельных терминалах после проверки PostgreSQL и MinIO.

```sh
npm --prefix backend run dev
npm --prefix frontend run dev
```

- [Сайт](http://127.0.0.1:5173/) и [админка](http://127.0.0.1:5173/admin/).
- [Готовность PostgreSQL и MinIO](http://127.0.0.1:3001/ready).
- [Локальная сборка и отдельная публикация GitHub Pages](tools/pages/README.md).

## Настройка Telegram и production

Для действующего VPS используйте [регламент staging](docs/staging.md). Не запускайте этот же токен на другой машине.

Для отдельного production-окружения настройте PostgreSQL, MinIO и секреты по [регламенту backend](backend/OPERATIONS.md). При запуске Node на хосте передайте подключения явно. Заполните параметры Telegram в `backend/.env` по образцу:

```dotenv
BOT_TOKEN=<токен_из_BotFather>
OWNER_TELEGRAM_IDS=<подтверждённые_ID_владельцев>
MINI_APP_URL=https://example.com/admin/
PORT=3001
HOST=127.0.0.1
STORAGE_DIR=/var/lib/goddest
```

| Переменная | Назначение |
| --- | --- |
| `BOT_TOKEN` | Токен Telegram-бота; обязателен вне локального Dev-режима. |
| `OWNER_TELEGRAM_IDS` | Подтверждённые числовые ID владельцев через запятую. Прежние переменные ADMIN_TELEGRAM_ID и ADMIN_TELEGRAM_IDS блокируют запуск в режиме Telegram. |
| `MINI_APP_URL` | Полный HTTPS-адрес админки с окончанием `/admin/`; его открывает кнопка бота. |
| `PORT` | Порт Express, по умолчанию 3001. |
| `HOST` | Адрес Express в Telegram-режиме. За локальным reverse proxy используйте `127.0.0.1`. |
| `STORAGE_DIR` | Постоянное хранилище метаданных и медиа; по умолчанию `storage` относительно рабочего каталога backend. На сервере задавайте абсолютный путь вне репозитория. |
| `ADMIN_DEV_MODE` | Значение `1` разрешено только вместе с `NODE_ENV=development`. В production используйте `0`. |

Команда `/id` показывает ID отправителя. Откройте личный чат, отправьте `/start` и нажмите «Открыть панель управления». Владелец приглашает сотрудников через «Администраторы». Обычная вкладка браузера прав не даёт.

Создайте `STORAGE_DIR` и предоставьте пользователю процесса backend права на запись. Соберите проект из его корня:

```bash
npm --prefix frontend run build
npm --prefix backend run build
```

Затем запустите backend:

```bash
cd backend
NODE_ENV=production ADMIN_DEV_MODE=0 npm start
```

Express обслуживает API и собранный сайт из `frontend/dist`, включая `/admin/`. Сохраняйте структуру `frontend/`, `backend/`, `shared/` при переносе на сервер. `npm run preview` во frontend предназначен для просмотра сборки и не заменяет production-сервер с API.

Для постоянной работы настройте перезапуск процесса средствами сервера, например systemd. Рабочим каталогом процесса должен быть `backend/`, а командой запуска — `node dist/index.js`; задайте `NODE_ENV=production` и `ADMIN_DEV_MODE=0`. Backend читает `.env` из рабочего каталога.

Перед Express настройте reverse proxy с HTTPS на тот же домен, который указан в `MINI_APP_URL`. Направляйте весь сайт, включая `/admin/`, `/api/` и `/health`, на `http://127.0.0.1:3001`. Для Nginx соответствующий фрагмент внутри настроенного HTTPS-сервера:

```nginx
client_max_body_size 300m;

location / {
    proxy_pass http://127.0.0.1:3001;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_read_timeout 900s;
    proxy_send_timeout 900s;
    proxy_request_buffering off;
}
```

HTTPS-сертификат и `server_name` настраиваются для вашего домена. Сохраняйте передачу `Authorization`, `Range` и `If-Match`, не кешируйте приватные API. Лимит загрузки и тайм-ауты должны соответствовать параметрам медиа в `.env.example`; по умолчанию допускается видео до 300 МиБ. Подробнее — [REVIEWS.md](REVIEWS.md).

## Проверки

Из корня проекта:

```bash
npm --prefix frontend run lint
npm --prefix frontend run tokens:check
npm --prefix frontend run build
npm --prefix backend run typecheck
npm --prefix backend test
npm --prefix backend run build
node frontend/scripts/check-service-unfold.mjs
node frontend/scripts/check-review-ribbon.mjs
node frontend/scripts/check-article-carousel.mjs
```

Браузерный сценарий `npm --prefix backend run test:ui` записывает данные. Используйте только [изолированное тестовое окружение](backend/OPERATIONS.md#интеграционные-проверки) с отдельной БД и бакетом. Для Playwright нужен установленный Chromium.

## Данные и обновления

Сохраняйте PostgreSQL и MinIO согласованно по [регламенту](backend/OPERATIONS.md#ежедневная-копия). Файлы старых модулей в `STORAGE_DIR` сохраняются отдельно. Перед обновлением проверьте ветку, локальные изменения, совместимость схемы и используемые тома. Секреты, загруженные медиа и сборки исключены из Git.

## Если не запускается

- `Укажите BOT_TOKEN`: для локальной разработки запускайте с `NODE_ENV=development ADMIN_DEV_MODE=1`; для Telegram заполните `.env`.
- `ADMIN_DEV_MODE требует NODE_ENV=development`: локальный режим включён с неподходящим окружением. Для production явно задайте `ADMIN_DEV_MODE=0`.
- Ошибки API в Vite: проверьте backend на порту 3001 и ответ `/health`. При смене порта обновите `DEV_API_TARGET` в `frontend/.env.local`.
- Админка просит открыть Telegram: в production это ожидаемое поведение; откройте её новой кнопкой из ответа бота на `/start`.
- Бот сообщает о конфликте polling: остановите второй процесс с тем же токеном.
- После переноса исчезли публикации: проверьте имя проекта, тома PostgreSQL и MinIO, затем `/ready`.

## Структура и дополнительные инструкции

- `frontend/` — публичный сайт и админка.
- `backend/` — API, Telegram-бот, миграции и работа с медиа.
- `shared/` — общие типы и геометрия изображений.
- [ADMIN-MINI-APP.md](ADMIN-MINI-APP.md) — устройство Mini App, работы и Telegram-авторизация.
- [REVIEWS.md](REVIEWS.md) — отзывы, загрузка медиа и API.
- [BOOKING.md](BOOKING.md) — заявки и Telegram-доставка.
- [frontend/GLASS.md](frontend/GLASS.md) — реализация стеклянных элементов интерфейса.
