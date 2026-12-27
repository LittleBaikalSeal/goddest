# Демонстрация на VPS

**Архивный регламент.** С этапа 11 действует [staging](staging.md). Демо заморожено для отката. Полная замена данных на действующем сервере запрещена.

Рабочий каталог на сервере — `/opt/goddess-demo`. Команды сервера выполняйте в нём. Обёртка `docker/demo/compose` фиксирует проект `goddess-demo` и оба файла Compose. Не запускайте здесь стандартный профиль site. У демо отдельный вход Express, нет авторизации, отправки заявок, Telegram, обработчиков очереди, импорта и очистки. Внешние ссылки записи и мессенджеров остаются действующими.

## Операции на сервере

```sh
docker/demo/compose ps -a
docker/demo/compose logs --tail 60 app caddy
docker/demo/compose restart app caddy
docker/demo/compose stop
docker/demo/compose up -d --no-build --wait app caddy
```

Команды независимы. Не используйте `down -v`. Следующая команда создаёт копию работающего демо.

```sh
docker/demo/compose run --rm --no-deps -T backup node dist/ops/backup.js "demo-$(date -u +%Y%m%d-%H%M%S)"
```

Дождитесь `Backup verified`, проверьте `unfinished: 0`. Комплект в `backups/` содержит только данные демо. Храните проверенную копию вне VPS по SSH. Файл `.env` с правами 0600 храните отдельно. Не пересоздавайте секреты для существующих томов.

## Обновление кода

Локально из корня проекта соберите production из текущих файлов. Для команд на рабочей машине и сервере задайте DEMO_HOST равным адресу демонстрационной версии. Сохраните адрес и проверенный ключ хоста вне публичного репозитория. Для SSH используйте уже проверенный ключ хоста. Если VPN перехватывает SSH, для проверенного интерфейса Wi-Fi можно добавить к rsync параметр `-e "ssh -B wlp0s20f3"`. На другом компьютере имя интерфейса может отличаться. Укажите свой уникальный номер выпуска вместо примера.

```sh
set -eu
release=demo-20261226-02
out=$(mktemp -d)
docker/demo/package.sh "$out/$release"
rsync -az "$out/$release" "root@${DEMO_HOST:?}":/opt/goddess-demo/
```

В пакет входят собранные файлы, общие модули исполнения и миграции. Зависимости устанавливаются по lock-файлу. Mini App в сборку не входит. После резервирования выполните на VPS следующие команды.

```sh
set -eu
release=demo-20261226-02
docker build -t "goddess:$release" "$release"
docker/demo/compose stop caddy app
sed -i "s/^APP_IMAGE=.*/APP_IMAGE=goddess:$release/" .env
docker/demo/compose run --rm --no-deps -T migrate
docker/demo/compose up -d --no-build --wait app caddy
curl -fsS "https://${DEMO_HOST:?}/api/v1/catalogue" -o /dev/null
```

Публичный экспорт поддерживает схемы 1797465625000 и 1797465626000. Он сохраняет имена подготовленных Hero только для соответствующих опубликованных услуг. При смене схемы заранее проверьте миграции на копии и пересмотрите фильтр экспорта. При сбое не открывайте трафик. Для совместимой схемы верните предыдущий тег APP_IMAGE и повторите запуск. Для несовместимой восстановите предыдущий комплект в пустые тома.

## Обновление данных

Локально проверьте имя проекта, состояние обоих хранилищ и отсутствие новых записей на время сверки. Нужны Python 3.11+, Docker, доступный образ PostgreSQL из compose.yaml и образ goddess:demo-build из package.sh.

```sh
set -eu
stamp=$(date -u +%Y%m%d-%H%M%S)
out=$(mktemp -d)
APP_IMAGE=goddess:demo-build BACKUP_DIR="$PWD/backups" docker compose -p goddess-dev run --rm --no-deps -T backup node dist/ops/backup.js "local-$stamp"
python3 docker/demo/export.py "backups/local-$stamp" "$out/public-$stamp"
rsync -a "$out/public-$stamp" "root@${DEMO_HOST:?}":/opt/goddess-demo/backups/
```

На сервер передавайте только каталог public после проверки. Скрипт восстанавливает дамп в одноразовую PostgreSQL без сети, исключает аудит, источники импорта, скрытые акции, неопубликованные отзывы и непривязанные файлы. Оригиналы заменены копиями производных. Демо непригодно для восстановления рабочей базы. При неизвестной схеме, иных черновиках, связанных импортированных отзывах или видео экспорт может остановиться. Сначала проверьте правила отбора. Полный локальный архив не отправляйте.

На VPS сделайте резервную копию демо. Укажите метку переданного комплекта. При обновлении выделите **новую пару томов**, сохранив предыдущую и тома Caddy.

```sh
set -eu
stamp=20261226-120000
test -f "backups/public-$stamp/manifest.json"
docker/demo/compose stop caddy app postgres minio
printf 'DEMO_DATA=%s\n' "$stamp" >>.env
docker/demo/compose up -d --no-build postgres init-bucket
docker/demo/compose wait init-bucket
docker/demo/compose run --rm --no-deps -T restore node dist/ops/restore.js "public-$stamp"
docker/demo/compose run --rm --no-deps -T migrate
docker/demo/compose up -d --no-build --wait app caddy
```

Проверьте `Restore verified`, число объектов, готовность и публичные страницы. При ошибке удалите только последнюю добавленную строку DEMO_DATA из .env и запустите прежний комплект. Не повторяйте restore поверх частично заполненного хранилища.

## Первый запуск и HTTPS

Для пустого VPS с Docker Engine и Compose 2.24.4+ подготовьте образы проекта, включая goddess-storage:local по [регламенту](../backend/OPERATIONS.md), и образ приложения с тегом goddess:demo91-public. Передайте только compose.yaml, compose.demo.yaml, .env.example, docker/{init-db,backup-role,init-bucket,create-env}.sh и docker/demo/{Caddyfile,compose,configure.sh}. Закройте каталог проекта правами 0700. При свободных портах 80 и 443 запустите `docker/demo/configure.sh ${DEMO_HOST}` один раз. Восстановите public-комплект по процедуре выше, пропустив остановку и добавление DEMO_DATA.

Caddy запрашивает [краткосрочный сертификат IP](https://letsencrypt.org/2026/01/15/6day-and-ip-general-availability) через [ACME](https://caddyserver.com/docs/caddyfile/directives/tls). Сохраняйте caddydata, следите за обновлением сертификата и доступностью портов. Для поддомена направьте A на IPv4 VPS, замените DEMO_HOST в .env, сохранив DEMO_BIND, и уберите блок tls с профилем shortlived из Caddyfile. Пересоздайте Caddy командой `docker/demo/compose up -d --no-deps --force-recreate caddy`. Проверьте сертификат и редирект HTTP без отключения проверки TLS.

Для защиты паролем только по HTTPS получите bcrypt-хеш интерактивно через `docker/demo/compose exec caddy caddy hash-password`. В закрытом файле `access/demo.caddy` поместите блок `basic_auth` с логином и хешем, как в [документации Caddy](https://caddyserver.com/docs/caddyfile/directives/basic_auth). Примените через `docker/demo/compose exec caddy caddy reload --config /etc/caddy/Caddyfile`. Проверьте 401 без пароля и вход в браузере по HTTPS. Для отключения вынесите файл за пределы access и повторите reload. robots.txt остаётся открытым.
