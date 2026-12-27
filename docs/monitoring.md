# Эксплуатация · журналы и оповещения

Команды рассчитаны на root в `/opt/goddess-staging` после установки этого выпуска. Монитор запускается через systemd на хосте независимо от app. Он использует Python 3.10+, стандартную библиотеку, системные curl, nsenter и Docker CLI. Второго polling нет. Доставка по умолчанию выключена.

## Быстрая диагностика

```bash
cd /opt/goddess-staging
docker/staging/compose ps -a
docker/staging/compose logs --since 15m --tail 100
journalctl -u goddess-monitor.service -u goddess-backup.service -u goddess-subscription.service --since today -o cat
journalctl -t goddess-operations -n 25 -o cat
systemctl list-timers --all 'goddess-*'
systemctl show goddess-monitor.service -p Result -p ExecMainStatus -p CPUUsageNSec -p MemoryPeak
```

Смотрите журналы на защищённой машине. Не отправляйте полный вывод, окружение, содержимое хранилища или необработанные исключения в чат. Для диагностики отдельных запросов используйте только JSON приложения.

```bash
goddess_app_logs() {
  docker/staging/compose logs --since 1h --no-log-prefix --no-color app bot
}
goddess_app_logs | grep -E '"level":(50|60),' | tail -40
goddess_app_logs | grep -E '"event":"(auth\.|http.rate_limited|dependency\.)' | tail -40
read -r -p 'X-Request-Id из ответа: ' rid
if [[ $rid =~ ^[0-9a-f-]{36}$ ]]; then
  goddess_app_logs | grep -F "\"requestId\":\"$rid\""
fi
```

Сервер создаёт новый идентификатор для каждого запроса. Для административных изменений это также `admin_audit.request_id`. В журнал не копируются содержимое аудита, SQL, данные форм, секреты и параметры адресов. После постановки видео в очередь ищите по `assetId`, у фоновой попытки свой идентификатор. Успешная выдача медиа, статика и штатные проверки доступности не создают HTTP-записей. Ранний отказ может содержать только шаблон раздела.

Pino пишет по одной строке JSON. Уровни `debug/info/warn/error/fatal` соответствуют 20/30/40/50/60. Переменные `LOG_LEVEL=info` и `SLOW_OPERATION_MS=1000` задаются в серверном `.env` для app и bot. При смене примените их при очередном выпуске. Уровень warn скроет сообщения о восстановлении. Версия равна тегу APP_IMAGE. Событие auth.started дедуплицируется на срок сессии в пределах одного процесса.

Примеры с вымышленными идентификаторами

```json
{"level":40,"time":1798370154759,"service":"goddess","event":"http.request","status":403,"durationMs":37,"method":"GET","requestId":"00000000-0000-4000-8000-000000000001","code":"FORBIDDEN","route":"/api/admin/session"}
{"level":40,"time":1798370165754,"service":"goddess","event":"video.retry","attempt":1,"durationMs":3,"retryMs":300000,"assetId":"00000000-0000-4000-8000-000000000002","code":"STORAGE"}
{"event":"backup.failed","phase":"disk_full","durationMs":1000}
```

## Бот, прокси и медиа

```bash
docker/staging/update-telegram --status
docker/staging/compose exec -T bot node -e "console.log('Polling age ms', Date.now()-Number(require('fs').readFileSync('/tmp/polling')))"
goddess_app_logs | grep -E '"event":"(telegram|video|media)\.' | tail -40
docker/staging/compose exec -T postgres psql -XAt -U postgres -d goddess -v ON_ERROR_STOP=1 < docker/staging/monitor/queue.sql
```

Первая команда выполняет HEAD через SOCKS5 с проверкой TLS и ожидаемого ответа Telegram без токена. Вторая показывает время с последнего успешного getUpdates. Первое ожидание обычно занимает до нескольких десятков секунд. Не запускайте вручную ещё один getUpdates. При ошибке обновления подписки смотрите события subscription.failed и subscription.rolled_back, [порядок восстановления прокси](staging.md#диагностика-и-откат).

Пять чисел очереди означают количество окончательных ошибок, метку последней такой ошибки в микросекундах, секунды текущей обработки, число ожидающих роликов и наибольшее опоздание запуска в секундах. Штатное ожидание следующей попытки не входит в опоздание. Сверьте video.retry или video.failed с событиями зависимости. При STORAGE проверьте MinIO, при DISK_FULL — место, при FORMAT — исходник, при FFMPEG или TIMEOUT — ресурсы и обработку. После устранения причины повторите через редактор. Монитор не меняет очередь и не удаляет файлы.

## Ресурсы, HTTPS и резервирование

```bash
uptime
free -h
df -h /opt/goddess-staging /var/lib/docker
df -i /opt/goddess-staging /var/lib/docker
docker stats --no-stream
journalctl --disk-usage
openssl s_client -connect 85.143.174.4:443 -verify_ip 85.143.174.4 -verify_return_error </dev/null 2>/dev/null | openssl x509 -noout -dates
systemctl show goddess-backup.service -p Result -p ExecMainExitTimestamp
TZ=Europe/Moscow find backups -mindepth 2 -maxdepth 2 -path 'backups/daily-*/.daily-ok' -printf '%T+ %h\n' | sort | tail -1
```

При отсутствии отметки проверьте журнал ежедневного задания. Стадии inventory, snapshot, integrity, pending и rotation соответствуют расчёту размера, созданию копии, проверке контрольных сумм, проверке незавершённых загрузок и ротации. Код disk_full означает, что расчётного запаса нет. Ручная копия не обновляет отметку ежедневной. Полную проверку делайте отдельно от тяжёлых операций.

```bash
read -r -p 'Имя копии daily-ГГГГММДД-ЧЧММСС: ' name
if [[ $name =~ ^daily-[0-9]{8}-[0-9]{6}$ ]]; then
  python3 docker/staging/verify.py "backups/$name"
fi
```

[Резервирование, проверка восстановления и выгрузка](staging.md#копии-восстановление-и-разработка) остаются прежними. Хранятся семь успешных ежедневных снимков. Неудачные и ручные копии автоматически не удаляются.

## Настройка мониторинга

Каждые 30 с проверяются ресурсы файловой системы проекта, шесть контейнеров, /health и /ready внутри app, SELECT 1 и очередь в PostgreSQL, готовность MinIO, TLS сайта, polling, Telegram через прокси, результат и таймеры копирования и подписки. Для разнесённых по разным дискам томов нужны дополнительные проверки соответствующих точек монтирования. Измерение CPU начинается со второго отсчёта. Время срабатывания округляется до ближайшей следующей проверки.

| Настройки в /etc/goddess-monitor.env | По умолчанию |
|---|---|
| DISK_WARN, DISK_CRIT и INODE_WARN, INODE_CRIT | 80% и 90% |
| RAM_MIN, RAM_SECONDS | доступно меньше 10% в течение 300 с |
| SWAP_WARN | от 90% в течение RAM_SECONDS при наличии swap |
| CPU_MAX, CPU_SECONDS | выше 95% в течение 600 с |
| SERVICE_SECONDS | 60 с для Docker, приложения, Caddy, PostgreSQL, MinIO |
| TELEGRAM_SECONDS, POLL_MAX_SECONDS | 180 с недоступности, getUpdates считается устаревшим через 90 с |
| RESTART_COUNT, RESTART_WINDOW | 3 перезапуска одного контейнера за 600 с |
| BACKUP_HOURS | ошибка задания или последняя успешная ежедневная копия старше 26 ч |
| VIDEO_SECONDS, QUEUE_SECONDS | 1200 с на обработку с запасом сверх 900 с FFmpeg, 300 с просрочки без активной обработки |
| CERT_WARN_HOURS, CERT_CRIT_HOURS | 48 и 24 часа для короткого сертификата IP со сроком около 160 ч |
| NOTIFY_INTERVAL, RETRY_MAX_SECONDS | пауза 60 с между сообщениями, повторы через 30, 60, 120 с и далее до 900 с |

Исчерпание трёх попыток видео учитывается при ближайшей проверке. Пока удерживается блокировка выпуска, монитор пропускает проверки сменяемых app, bot и видео. При потере Docker неизвестные состояния не считаются восстановлением. Новый контейнер начинает отдельный счётчик перезапусков.

Состояние и очередь хранятся в `/var/lib/goddess-monitor/state.json` с правами 0600. Последнее изменение по каждому инциденту сохраняется атомарно до отправки, до 12 событий объединяются. При восстановлении прокси отложенная доставка повторяется без ожидания остатка задержки. Если сбой уже устранён, придёт итог с длительностью. Потеря ответа после успешной доставки может привести к повтору. При полном диске запись состояния может быть невозможна.

Пример двух уведомлений, время московское

```text
Богиня · 27.12 06:01 МСК
🔴 Ошибка резервного копирования с 27.12 06:01. Последняя ежедневная копия — 26.12 06:00. Недостаточно свободного места. Свободно 3.8 ГБ.

Богиня · 27.12 06:08 МСК
🟢 Резервная копия снова актуальна. Сбой длился 7 мин 0 с.
```

## Установка после согласования

1. Сверьте время, свободное место и текущий тег app. Проверьте копию и возможность восстановления, сохраните старые служебные файлы и закрытую копию серверного .env. Выберите время между заданиями. Не меняйте тома, домен, сеть или авторизацию.
2. Соберите образ с уникальным тегом [по инструкции выпуска](staging.md#выпуск-кода). Поставка приложения не обновляет инфраструктуру. Через проверенный SSH отдельно перенесите в закрытый каталог и сравните с серверными файлами `compose.yaml`, `compose.staging.yaml`, а из `docker/staging/` — backup, operation.sh, release, verify.py, telegram/update.py, каталог monitor, monitor.env.example и оба goddess-monitor.*. Установите согласованный набор одновременно с сохранением владельца root и прав запуска. Не заменяйте серверные секреты локальным .env. Сохраните действующие sing-box.yaml, telegram/subscription.py и маркер .telegram-sing-box.
3. Подготовьте `/etc/goddess-monitor.env` с правами 0600. Переносите только настройки монитора через SSH. На машине разработчика можно использовать подготовленный `~/.config/goddess/monitor.env`. Для новой установки на сервере доступен шаблон. Скопируйте его только при отсутствии файла.

```bash
test -e /etc/goddess-monitor.env || install -o root -g root -m 0600 docker/staging/monitor.env.example /etc/goddess-monitor.env
stat -c '%U %a' /etc/goddess-monitor.env
sudoedit /etc/goddess-monitor.env
```

Укажите MONITOR_HOST без схемы и пути. В TECH_TELEGRAM_IDS оставьте только подтверждённый личный числовой ID технического владельца. Поле независимо от списка владельцев и сотрудников. Формат для нескольких согласованных технических получателей — числа через запятую без пробелов. Бот должен иметь открытый личный чат. Токен берётся из существующей строки BOT_TOKEN в серверном .env и передаётся curl через stdin. Включение ALERTS_ENABLED=1 при пустом списке — ошибка. До отдельного согласования оставьте 0.

4. Проверка без отправки и записи состояния. Файл принадлежит root и содержит только простые присваивания. Не используйте трассировку shell.

```bash
docker/staging/compose config --quiet
systemd-analyze verify docker/staging/goddess-monitor.service docker/staging/goddess-monitor.timer
goddess_monitor_check() (
  set -a
  . /etc/goddess-monitor.env
  set +a
  python3 -B docker/staging/monitor/run.py --check
)
goddess_monitor_check
```

В выводе проверьте postgres, minio, live, ready, proxy, poll_age в секундах, остаток cert в часах, список problems и pending. В problems попадают и краткие отклонения до порога уведомления. Проверьте доступность через HTTPS и работу бота до выпуска.

5. Проверьте тег через `docker/staging/release "goddess:$tag" --check`. После успешной проверки выполните `docker/staging/release "goddess:$tag"`. Этот сценарий делает копию и меняет только app и bot. Для этапов 13.1–13.2 миграций нет. При совместном выпуске с [историей действий](../backend/OPERATIONS.md#история-действий) сначала примените её миграцию. Проверьте версии в журнале, ответы сайта, отказ без авторизации, polling, /ready и монитор. Для PostgreSQL подготовлены log_min_messages=fatal и log_error_verbosity=terse вместе с запретом параметров и выводом ошибочного запроса только при PANIC. Это сокращает и обычные серверные сообщения. Применяйте при отдельном согласованном обслуживании PostgreSQL, прикладные ошибки остаются видимы в Pino.
6. Включите только сбор состояния, убедившись, что ALERTS_ENABLED=0.

```bash
install -m 0644 docker/staging/goddess-monitor.{service,timer} /etc/systemd/system/
systemctl daemon-reload
systemctl enable --now goddess-monitor.timer
systemctl list-timers goddess-monitor.timer
journalctl -u goddess-monitor.service -n 25 -o cat
goddess_monitor_check
```

Убедитесь, что после двух циклов Result=success. При monitor.failed проверьте рабочий каталог, маркер .staging, права и значения настроек, синтаксис файла состояния, место и доступ к Docker. Для проверки новых порогов или адресата используйте sudoedit и goddess_monitor_check. Служба читает настройки при каждом запуске.

7. Только после разрешения **на реальную отправку** выполните разовый тест. Он отправит сообщение каждому указанному техническому получателю без изменения очереди или включения постоянной доставки.

```bash
(
  set -a
  . /etc/goddess-monitor.env
  set +a
  ALERTS_ENABLED=1 python3 -B docker/staging/monitor/run.py --test
)
```

После подтверждения получения и отдельного решения о включении поменяйте ALERTS_ENABLED на 1 в файле. На ближайшем запуске будут отправлены действующие инциденты. При выключенной доставке монитор продолжает учитывать состояние, очередь для отключённых адресатов очищается.

### Отключение и откат

```bash
systemctl disable --now goddess-monitor.timer
systemctl stop goddess-monitor.service
```

Файл состояния сохранится. Для возврата приложения при совместимой схеме используйте проверенный старый тег через release, затем верните сохранённые служебные файлы единым комплектом. Проверьте состояние сервисов и последний успешный getUpdates. Если сбой произошёл на фазе activation, проверьте фактический тег контейнеров и APP_IMAGE в .env по отдельности. Не восстанавливайте старые данные поверх текущего содержимого.

### Расход ресурсов и ротация

Docker local ограничен 10 МиБ × 3 для каждого из пяти основных контейнеров и 1 МиБ × 2 для прокси. Ориентир для шести активных контейнеров — 152 МиБ без временных контейнеров, накладных расходов и сжатия. В изолированных тестах 772 записи http.request занимали в среднем 211 байт на строку без обёртки Docker. При одном таком запросе в секунду это около 17,5 МиБ в сутки до сжатия. События медиа, авторизации и ошибок добавляют объём. Общий access log Caddy выключен. Дополнительных файловых журналов нет.

Файл `docker/staging/90-goddess-journal.conf` ограничивает постоянный журнал 512 МиБ с резервом 2 ГиБ и временный 64 МиБ. Это общесистемная настройка. Проверьте `systemd-analyze cat-config systemd/journald.conf` и текущий размер. Только при отдельном согласовании установите файл в /etc/systemd/journald.conf.d/ и примените при плановом обслуживании. Не запускайте vacuum. Лимит влияет на последующую ротацию журналов всех служб.

Ограничения службы — 128 МиБ и 40% одного ядра на время проверки. Локально четыре замера с реальными Docker, PostgreSQL и MinIO заняли 1,34 с и 0,72 процессорной секунды суммарно. Это около 0,6% одного ядра при шаге 30 с. Python занимал около 25 МиБ, максимальный RSS отдельного процесса около 28 МиБ. Состояние теста — 1,3 КБ. Измерение исключает Docker daemon, полноценные сетевые пробы, systemd и доставку. Оцените суммарный пик и время на хосте после установки.

### Независимая проверка

При потере VPS, Docker или прокси немедленная доставка через этого бота невозможна. Предлагается отдельная постоянно включённая машина в другой сети. Каждую минуту проверять HTTPS главной страницы и публичный GET /api/v1/branches с проверкой статуса и разбора JSON без сохранения ответа. После трёх ошибок подряд и при восстановлении отправлять письмо техническому владельцу через согласованный почтовый канал. Для контроля самого таймера можно отдельно согласовать отправку на эту машину отметки времени последней успешной проверки. Без согласования внешние службы не подключаются.

## Повторение локальных проверок

Из корня проекта без рабочих токенов

```bash
(cd backend && npm run typecheck && npm run build && npm test)
python3 -B -m unittest discover -s docker/staging/monitor
python3 -B -m unittest discover -s docker/staging/telegram
systemd-analyze verify docker/staging/goddess-monitor.service docker/staging/goddess-monitor.timer
```

Тесты с записью запускайте только на [изолированной установке](development.md). Штатный сервис integration включает logging.test.mjs. Для videos.test.mjs нужны отдельная чистая очередь и Chromium. Проверки уведомлений в тестах используют подмену транспорта.
