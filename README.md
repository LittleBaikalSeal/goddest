# Богиня

Сайт центра косметологии по макету Figma и Telegram Mini App для управления работами, контактами и отзывами. Frontend — React, TypeScript, Vite и Tailwind CSS; backend — Express и Telegram-бот на grammY.

## Требования

- Node.js 24.x и npm 11.x. Проверено на Node.js 24.22.3 и npm 11.19.1.
- Git.
- Для рабочего Telegram-режима: токен бота, числовые Telegram ID администраторов и публичный HTTPS-домен.

Для филиалов нужны PostgreSQL и MinIO. После установки зависимостей настройте [локальную инфраструктуру и перенос](backend/OPERATIONS.md#локальная-разработка-и-перенос-филиалов). Запускайте один экземпляр backend. Файловые модули и Telegram long polling рассчитаны на один процесс.

## Установка

```bash
git clone https://github.com/LittleBaikalSeal/goddest.git
cd goddest
npm --prefix backend ci
npm --prefix frontend ci
cp backend/.env.example backend/.env
```

У каждой части собственные `package.json` и `package-lock.json`; команды npm выполняйте в соответствующем каталоге или с `--prefix`. В корне общего npm-пакета нет.

## Локальный запуск без Telegram

Первый терминал, из корня проекта:

```bash
cd backend
NODE_ENV=development ADMIN_DEV_MODE=1 HOST=127.0.0.1 PORT=3001 npm run dev
```

Второй терминал, также из корня проекта:

```bash
cd frontend
npm run dev -- --port 5173 --strictPort
```

- Сайт: [http://127.0.0.1:5173/](http://127.0.0.1:5173/).
- Админка: [http://127.0.0.1:5173/admin/](http://127.0.0.1:5173/admin/).
- Проверка backend: [http://127.0.0.1:3001/health](http://127.0.0.1:3001/health), ответ `{"status":"ok"}`.

Vite направляет API проекта на порт 3001. Для стандартного локального запуска оставляйте backend на этом порту. Dev-режим слушает только `127.0.0.1`, отключает Telegram-бота и позволяет войти в админку из локального браузера. Токен бота для этого не нужен.

Отправка заявки в Telegram без бота возвращает ошибку, а не демонстрационный успех. На свежей установке загруженных работ и отзывов нет: добавьте и опубликуйте их в админке либо восстановите хранилище из резервной копии. Остановка серверов — `Ctrl+C` в каждом терминале.

## Настройка Telegram и production

Заполните `backend/.env` по образцу:

```dotenv
BOT_TOKEN=<токен_из_BotFather>
ADMIN_TELEGRAM_IDS=<числовой_ID_администратора>
MINI_APP_URL=https://example.com/admin/
PORT=3001
HOST=127.0.0.1
STORAGE_DIR=/var/lib/goddest
```

| Переменная | Назначение |
| --- | --- |
| `BOT_TOKEN` | Токен Telegram-бота; обязателен вне локального Dev-режима. |
| `ADMIN_TELEGRAM_IDS` | Числовые ID администраторов через запятую. Поддерживается прежнее имя `ADMIN_TELEGRAM_ID`. |
| `MINI_APP_URL` | Полный HTTPS-адрес админки с окончанием `/admin/`; его открывает кнопка бота. |
| `PORT` | Порт Express, по умолчанию 3001. |
| `HOST` | Адрес Express в Telegram-режиме. За локальным reverse proxy используйте `127.0.0.1`. |
| `STORAGE_DIR` | Постоянное хранилище метаданных и медиа; по умолчанию `storage` относительно рабочего каталога backend. На сервере задавайте абсолютный путь вне репозитория. |
| `ADMIN_DEV_MODE` | Значение `1` разрешено только вместе с `NODE_ENV=development`. В production используйте `0`. |

В `ADMIN_TELEGRAM_IDS` нужны числовые ID, а не `@username`. Команда `/id` у уже запущенного бота показывает ID отправителя. Администраторы должны открыть личный чат с ботом и запустить его, чтобы получать заявки. После настройки отправьте `/start` и нажмите «Открыть админ-панель». В рабочем режиме вход в админку выполняется через Telegram; обычная вкладка браузера не даёт прав администратора.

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
npm --prefix frontend run build
npm --prefix backend run typecheck
npm --prefix backend test
npm --prefix backend run build
node frontend/scripts/check-service-unfold.mjs
node frontend/scripts/check-review-ribbon.mjs
node frontend/scripts/check-article-carousel.mjs
```

Браузерная проверка сайта и админки, из `backend/`:

```bash
npm run reviews:browser
npm run test:ui
```

Первая команда устанавливает Chromium для Playwright. Если браузер уже установлен в нестандартный каталог, укажите `PLAYWRIGHT_BROWSERS_PATH` при установке и запуске теста. Проверка сама запускает временные серверы и использует отдельное временное хранилище. Для обычной работы сайта и ручного добавления отзывов Chromium не требуется.

## Данные, резервные копии и обновления

- В `STORAGE_DIR` остаются работы, отзывы и исходники прежних контактов. Сохраняйте его отдельно от резервной копии PostgreSQL и MinIO.
- Для согласованной резервной копии остановите backend и скопируйте весь `STORAGE_DIR`, затем снова запустите процесс. При восстановлении сохраняйте права доступа пользователя backend.
- Обновление: `git pull --ff-only`, `npm ci` в обоих пакетах, сборка обеих частей, перезапуск backend. Сначала сделайте резервную копию данных.
- `.env`, загруженные медиа, `node_modules`, сборки и локальные кеши исключены через `.gitignore`. Пример настроек `.env.example` и оба lock-файла находятся в репозитории.

## Если не запускается

- `Укажите BOT_TOKEN`: для локальной разработки запускайте с `NODE_ENV=development ADMIN_DEV_MODE=1`; для Telegram заполните `.env`.
- `ADMIN_DEV_MODE требует NODE_ENV=development`: локальный режим включён с неподходящим окружением. Для production явно задайте `ADMIN_DEV_MODE=0`.
- Ошибки API в Vite: проверьте backend на порту 3001 и ответ `/health`. При смене порта обновите proxy в `frontend/vite.config.ts`.
- Админка просит открыть Telegram: в production это ожидаемое поведение; откройте её новой кнопкой из ответа бота на `/start`.
- Бот сообщает о конфликте polling: остановите второй процесс с тем же токеном.
- После переноса исчезли публикации: проверьте путь `STORAGE_DIR`, перенесённые файлы и права доступа.

## Структура и дополнительные инструкции

- `frontend/` — публичный сайт и админка.
- `backend/` — API, Telegram-бот и файловое хранилище.
- `shared/` — общие типы и геометрия изображений.
- [ADMIN-MINI-APP.md](ADMIN-MINI-APP.md) — устройство Mini App, работы и Telegram-авторизация.
- [REVIEWS.md](REVIEWS.md) — отзывы, загрузка медиа и API.
- [BOOKING.md](BOOKING.md) — заявки и Telegram-доставка.
- [frontend/GLASS.md](frontend/GLASS.md) — реализация стеклянных элементов интерфейса.
