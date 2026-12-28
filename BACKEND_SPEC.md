# «Богиня» · Backend и PostgreSQL

Редакция от 18.12.2026. Применённая схема описана в backend/migrations. После этапов 1–3 каждый раздел реализуется целиком по §10.

На этапе 4 Mini App и сайт подключены к API филиалов, их галерей и специалистов. Файловые маршруты контактов отключены.

## 1. Границы и текущее состояние

Сайт и Telegram Mini App остаются двумя точками входа Vite. В базе находятся записи каталога и публикации. Композиция страниц, общие заголовки, декоративные ресурсы, тексты общих секций, стили, брейкпоинты, анимации и WebGL остаются во frontend. Вакансии, юридические страницы и оборудование не получают собственных редакторов в этом проекте. Источник реального каталога, цен и контента — предоставленные владельцем материалы оригинального сайта клиники. Данные frontend служат для сверки форматов и маршрутов. Не заполнять пробелы примерами из макета.

| Область и источник в репозитории | Что работает сейчас | Следствие |
|---|---|---|
| backend/src/index.ts, app.ts, features/telegram | Express 5, TypeScript ESM, grammY long polling, статика в режиме telegram, /health. Общая очистка медиа при старте и раз в час | Один процесс и один потребитель Telegram. Сохранить команды и сценарий добавления работ через бота |
| features/admin на обеих сторонах, frontend/admin/index.html | Проверка initData на каждом запросе, список Telegram ID, отдельный локальный режим, GET /api/admin/session. В AdminApp подключены контакты, специалисты, работы и отзывы | Расширять существующее меню, ленивые разделы, обработку BackButton, несохранённых изменений и истечения доступа |
| features/contacts, shared/contacts.d.mts | Филиалы и упорядоченные галереи в PostgreSQL, файлы в MinIO | Проверять revision при записи. Сохранять slug после публикации |
| features/works/store.ts, telegram/works, shared/work-frame.mjs | PostgreSQL, MinIO, общая запись Mini App и бота | Геометрию определяют размеры work-preview. Работа связана с категорией и услугами, привязка специалистов не используется |
| features/reviews, shared/reviews.d.ts | PostgreSQL, MinIO, ручные отзывы, источники Яндекс и 2ГИС, защищённый просмотр видео | Расписание выключено. Фильтры используют UUID услуг и специалистов. Подробности в REVIEWS.md |
| features/booking/router.ts | POST /api/booking отправляет сообщение в Telegram, проверяет Origin, оба согласия и повтор по requestId в памяти 15 минут, ограничивает частоту | Оставить маршрут, формат ошибок и временные ограничения. После рестарта дедупликация теряется. Не хранить заявки в БД |
| frontend/src/features/{works,reviews,contacts} | GET работ, филиалов и отзывов возвращает {items}. Работы опрашиваются каждые 15 с, отзывы каждые 60 с, контакты при открытии и возврате видимости | Сохранить интервалы, отмену, последнее успешное состояние при сетевой ошибке и обработку пустого ответа |

### Различия с предварительной моделью

- Фильтры и галерея используют UUID филиала. Карта, расписание, инструкции и фотографии поступают из API. До переноса рейтингов сохранён текущий показатель 5/34 для ablukova.
- Из profiles.ts и catalogue.ts перенесены 15 карточек, включая портреты и настройки кадра. Привязка макета к исходным UUID сохраняет оформление при изменении ФИО. Показатели стажа и отзывов из макета оставлены только на исходных карточках по решению владельца. Они не являются данными API. Старый флаг video не обозначает реальный файл.
- Данные услуг перенесены в PostgreSQL. Историческая цена «Лечения акне» 6 000 ₽ оставлена в архивном поле и не назначает тариф. Медицинский код может повторяться, сумма может отсутствовать. BonusIntro, Prices в режиме bonus и BonusServiceDetail должны получать описание программы и бонусные предложения из API. При переносе сохранены обе исходные строки масок с отдельными адресами masks и masks-2.
- У работ service и category сейчас свободный текст. Для фильтров нужны UUID, для точной подписи старых карточек оставляем необязательную редакционную подпись. Категорию витрины задаём отдельно от списка услуг. У отзывов текстовый поиск по фамилии не доказывает связь со специалистом. Связи подтверждает редактор.
- В ReviewsPage.tsx среднее выбранных опубликованных отзывов либо 4,7 из макета попадает в карточки площадок. Заменить это и статичные числа в контактах проверенными данными с областью действия и временем замера. При отсутствии данных скрывать число. Для Google, ZOON и ПроДокторов нет импортёров. Администратор вручную вносит и обновляет замеры в Mini App. Импорт отзывов их не меняет.
- Исходные акции brush, machine и mask перенесены из promotions/data.ts с датой окончания 30.11.2026. Даты начала в исходнике отсутствуют. Демонстрационная запись protocol исключена. Данные блока лояльности брать из описания программы, оформление оставить во frontend.
- Статьи и новости используют единую ленту. Демонстрационные данные articles/data.ts исключены из выдачи. Автор выбирается из специалистов, основное видео относится к закреплённой публикации. Оба поля необязательны. Внутри статьи доступны независимые блоки видео и изображений. Без отдельной обложки cover_id ссылается на тот же файл, что и image_id. Видео также предусмотрено в SpecialistStage и ServiceDetail. Для одного слота достаточно nullable FK на videos в каждом владельце. Вложения отзывов имеют собственную модерацию, им не нужна публичная карточка видео.

### Production-маршруты

Сопоставление backend/src/app.ts с frontend/src/app/{App,routes}.tsx и vite.config.ts по исходникам.

| URL | Текущее поведение Express при прямом GET |
|---|---|
| / и /admin/ | Разные index.html через express.static при наличии dist |
| /works, /specialists, /prices, /promotions, /about, /reviews, /contacts, /jobs, /loyalty, /legal | Есть в регулярном выражении |
| /services, /articles, /articles/:slug, /jobs/:slug, /loyalty/:slug | Отсутствуют, возможен 404 при обновлении |
| /services/:slug, /promotions/:slug | Только [a-z-]+, цифры исключены |

Цель — после API, health и статики отдавать публичный index только на GET/HEAD перечисленных страниц, с необязательным конечным слешем. Единый список допустимых групп и правило slug в shared, тесты на /articles/article-1 и все существующие значения. /admin → /admin/, сохранять отдельный HTML. Не перехватывать неизвестные API, файлы и дополнительные уровни пути. Для неизвестной детали допустимой формы первоначально HTML 200 и экран 404 по ответу API 404, при требовании настоящего HTTP 404 проверять существование перед sendFile. Сетевой сбой не трактовать как отсутствие записи.

## 2. Модульный монолит

- Сохранить backend/src/app.ts как сборку HTTP, index.ts как запуск, остановку и планирование. В features оставить admin, telegram, booking, contacts (владелец branches), works, reviews. В contacts включить галерею филиала. Добавить loyalty (условия программы и самостоятельные бонусные предложения), specialists, catalog (услуги и прайс), promotions, videos, articles, media, catalog-import. Внутри модуля router → схема входа → прикладные операции → repository. Разделять файлы по мере роста. Бот вызывает те же операции, что и Mini App. Для первоначального переноса предусмотреть отдельную команду импорта подготовленного снимка оригинального сайта через прикладные операции модулей. Она не зависит от будущего обмена XLSX.
- Общие db, config, http/errors, audit и клиент хранилища не знают бизнес-моделей. Передавать PoolClient в операции общей транзакции. Межмодульные проверки через публичные функции, агрегирующие чтения через явные SQL-проекции. Не импортировать чужие router/store. Убрать зависимость reviews от works/images при выделении media. shared содержит контракты без серверных секретов и существующую геометрию.
- Рекомендуются pg и параметризованный SQL для явных JOIN, блокировок и пакетных команд, node-pg-migrate для упорядоченных изменений с SQL-ограничениями, Zod для строгих DTO и окружения, клиент minio для внутренних S3-операций, pino с редактированием полей для журналов. Сохранить Express, grammY, Sharp, Cheerio и Playwright. FFmpeg и ffprobe запускать через spawn с фиксированными аргументами без shell. Для будущего XLSX — ExcelJS для типизированных ячеек и потоковой записи, yauzl для предварительных лимитов ZIP. До установки проверить поддержку целевого Node, лицензии, уязвимости и тестовые файлы. ORM и внешняя очередь не требуются.
- Миграции в backend/migrations, неизменяемые после применения, с последовательным номером и журналом инструмента. Отдельная роль DDL, запуск один раз под advisory lock до переключения приложения. Сначала добавление совместимых структур, затем заполнение, проверка ограничений, позднее удаление старых структур. Обычная миграция в транзакции, CREATE INDEX CONCURRENTLY отдельно. Проверять пустую БД и обновление с предыдущей версии. Исправление вперёд либо восстановление копии при потере данных.

## 3. Словарь PostgreSQL

Нотация ниже задаёт состав таблиц, включая разворачиваемые наборы колонок. Все поля NOT NULL, кроме помеченных ?. T = timestamptz, J = jsonb, U = uuid, I = integer, S = text, B = boolean, N = numeric. Список значений через вертикальную черту означает text с CHECK. Стрелка означает FK на id указанной таблицы, тип U. PK, UNIQUE создают собственные B-tree. Остальные индексы перечислены отдельно. Все поля времени передаются с зоной, в API ISO 8601 UTC. Значимые обязательные строки после trim непустые, исключения с пустым default указаны явно.

| Набор | Поля |
|---|---|
| ID | id U PK default gen_random_uuid() |
| V | ID, revision U default gen_random_uuid(), created_at T default now(), updated_at T default now() |
| O | position I default 0 CHECK 0..99999 |
| P | V, O, status draft/published/hidden default draft, published_at T?, CHECK published требует published_at |
| L | slug S UNIQUE, slug_locked B default false, длина 1..120, CHECK ^[a-z0-9]+(-[a-z0-9]+)*$ |
| H | bytea длиной 32 байта, SHA-256 |
| M | bigint в копейках, 0..9007199254740991, без float |

Для каждой P, кроме articles, индекс (position,created_at DESC,id) WHERE status='published'. Для каждой V с административным списком индекс (updated_at DESC,id). Для каждого FK добавить B-tree (fk), только если нет полного индекса с этим первым полем. Частичный индекс не заменяет полный для удаления. Составные индексы ниже заменяют одиночные с тем же префиксом. Не индексировать JSONB и низкоселективные флаги без запроса.

Для L при первом переходе в published устанавливать slug_locked=true (включая постановку в отложенную публикацию). При переносе сразу блокировать slug ранее опубликованных записей, даже если дата первой публикации неизвестна. CHECK требует slug_locked в published. Триггер запрещает снимать блокировку и менять заблокированный slug, включая hidden и повторный draft. API, XLSX и первоначальный импорт проверяют это же правило до записи.

### 3.1. Медиа и видео

| Таблица | Поля и ограничения | Дополнительные индексы |
|---|---|---|
| media_assets | V, kind image/video, requested_profiles S[] default ARRAY[]::text[], state uploading/processing/ready/failed/deleting, object_key S UNIQUE, original_name S?, mime S?, bytes bigint? >0, sha256 H?, width I? >0, height I? >0, duration_ms bigint? >0, uploader_id bigint?, upload_expires_at T?, upload_etag S?, upload_confirmed_at T?, expires_at T?, attempts I default 0 >=0, next_attempt_at T?, error_code S? | Для uploading по (upload_expires_at,id) без ETag с заданным сроком и (next_attempt_at,id) с ETag, (next_attempt_at,id) WHERE state IN ('processing','deleting'), (expires_at,id) WHERE expires_at IS NOT NULL |
| media_variants | ID, asset_id → media_assets, profile S, recipe I >0, object_key S UNIQUE, mime S, bytes bigint >0, sha256 H, width I >0, height I >0, duration_ms bigint? >0, created_at T default now(), UNIQUE(asset_id,profile,recipe) | По ключу профиля |
| videos | P, title S, description S default '', asset_id → media_assets?, vk_video S?, article_clip boolean default false, cover_id → media_assets? | Ровно один источник, файл или VK |

У processing обязательны checksum, bytes и mime, у ready дополнительно размеры и для видео длительность. У image длительность NULL. Размеры оригинала после учёта ориентации, размеры конкретного вывода в variants. Профили из закрытого списка раздела 5. В variants только завершённые объекты. У videos обязателен видеофайл, cover — необязательное изображение, иначе превью средствами плеера. Разные публикации могут использовать одинаковый asset.

### 3.2. Филиалы, специалисты и каталог

| Таблица | Поля и ограничения | Дополнительные индексы |
|---|---|---|
| branches | P, L, name S?, address varchar(200), phone varchar(32), map_url S, map_oid S?, latitude N(9,6)?, longitude N(9,6)?, timezone S default 'Europe/Ulyanovsk' CHECK timezone='Europe/Ulyanovsk', hours J?, directions J default '[]', entrance S? | Координаты обе NULL либо обе заданы в пределах ±90 и ±180 |
| branch_media | branch_id → branches, asset_id → media_assets, O, PK(branch_id,asset_id), UNIQUE(branch_id,position) DEFERRABLE INITIALLY DEFERRED | По FK, порядок по position |
| loyalty_program | V, singleton B default true CHECK singleton UNIQUE, title S, description S, cards J, referral J, details J, image_id → media_assets?, status draft/published/hidden default draft, published_at T?, CHECK published требует published_at | Одна запись для /loyalty |
| loyalty_offers | P, L, title S, description S default '', conditions S?, medical_code varchar(64) default '', image_id → media_assets?, points I? >0, CHECK published требует points | По общим правилам |
| specialists | P, surname S, given S, description S default '', portrait_id → media_assets?, portrait_width N >0, face_center N 0..100, home_portrait J?, portrait_placements J, video_id → videos? | UNIQUE((home_portrait->>'role')) WHERE status='published' AND home_portrait IS NOT NULL |
| specializations | V, O, title S | UNIQUE(lower(btrim(title))) |
| service_categories | P, L, title S, parent_id → service_categories?, CHECK parent_id IS DISTINCT FROM id | (parent_id,position,id) |
| services | P, L, category_id → service_categories, is_landing B default false, title S, card_title S?, summary S default '', description S default '', card_image_id → media_assets?, hero_image_id → media_assets?, video_id → videos?, indications J default '[]', contraindications J default '[]', mechanism S?, details J default '[]', medical_code varchar(64) default '', amount M?, old_amount M? | (category_id,position,id), UNIQUE(category_id) WHERE is_landing |
| promotions | P, L, title S, card_title S?, description S default '', conditions S default '', image_id → media_assets?, hero_image_id → media_assets?, combined B default false, amount M?, old_amount M?, starts_at T?, ends_at T?, CHECK ends_at IS NULL OR starts_at<ends_at, правило old_amount как у services | (ends_at,starts_at) WHERE status='published' |

hours — объект по дням ISO 1..7 с массивами непересекающихся пар [«HH:mm», «HH:mm»], например {"1":[["10:00","20:00"]],"2":[],"3":[],"4":[],"5":[],"6":[],"7":[]}, пустой день закрыт, NULL означает неизвестно. directions — массив {title,text}. Для всех филиалов, календарных дат, расписаний и сроков действует Europe/Ulyanovsk. phone — 5..15 цифр с разделителями, map_url — проверенная ссылка маршрута, iframe строится из OID либо адреса на фиксированном домене. home_portrait — {role: primary или secondary,x,y,width,height}, конечные координаты на сцене 1920×814, размеры положительны. У опубликованного специалиста нужен портрет. portraitPlacements — ручные поправки к автоматической композиции. Ключи primary и secondary относятся к двум позициям на главной, catalogue к странице специалистов. Для каждого вида общие на всех экранах x и y в процентах ширины содержимого сцены (от −100 до 100) и scale в процентах (целое от 50 до 200). Отсутствие ключа означает автоматическое положение. При PUT без portraitPlacements сохранить действующие поправки.

branch_media содержит только готовые изображения интерьера. Добавление, удаление связи и перестановка меняют revision филиала. Одно фото может входить в разные галереи. Загружать через POST /api/admin/v1/media?purpose=interior. Проверяется готовый вариант image/1.webp. Исходное назначение отдельно не хранится, поэтому совместимые изображения с таким же вариантом можно использовать повторно. Администратор может добавить свою загрузку или фото из другой галереи. После привязки всем администраторам доступен просмотр производного изображения. Права на оригинал остаются у загрузившего. Программа едина для сети, поэтому у предложений нет отдельного program_id. Публикация предложения требует целой положительной стоимости в баллах. Если стоимость неизвестна, оставить NULL в черновике. Показывать только при опубликованной программе, включая прямой URL /loyalty/:slug. Каждое предложение самостоятельно, с собственным необязательным медицинским кодом. Баллы не конвертируются в деньги и не меняют прайс. Балансы пациентов, начисления и списания вне проекта.

**Услуги и прайс-лист.** Действующая схема, правила и полные контракты описаны в [этапе 7](docs/stage7.md). GET /api/v1/catalogue и /api/admin/v1/catalogue возвращают service-categories и services в одном снимке. Публичный снимок включает опубликованные услуги с опубликованной цепочкой категорий. GET /api/v1/showcases возвращает три независимо упорядоченных списка. [Этап 7.1](docs/stage71.md) описывает меню и фотографии прайса. Услуги сохраняют индивидуальные URL и единый шаблон. Ввод суммы в редакторе услуги исключён.

У services добавлены show_price, home_position, catalogue_position и menu_position. Отсутствие позиции выключает только соответствующее место показа. Публичный menuCategories содержит явно назначенные доступные непустые разделы в порядке привязки. Административный hiddenMenuCategoryIds управляет service_price_categories.show_in_menu. Параметры отсутствующих в старом запросе настроек сохраняются. У price_categories.image_id внешний ключ на media_assets. Для назначения нового изображения категории используется та же загрузка purpose=price и поле imageId, что и у предложения. В публичном прайсе поле image позиции и категории содержит URL собственной производной либо null. Фото услуги в прайс не передаётся. Административный ответ сохраняет связи serviceIds и идентификаторы imageId.

Сумма amount в копейках и priceFrom рассчитываются на сервере до поиска и пагинации из доступных позиций. При showPrice=false или отсутствии денежных значений amount=null. У страниц oldAmount=null. Значения старых колонок services сохранены. medicalCode необязателен. details содержит упорядоченные блоки {title, paragraphs: string[]}.

GET /api/v1/prices возвращает прайс с независимым деревом, GET /api/v1/services/:slug/prices — только назначенные опубликованные предложения. Одна позиция может иметь несколько размещений и несколько текущих и прежних сумм. Для управления служат ресурсы price-categories и price-items, для предпросмотра — POST /api/admin/v1/prices/preview. Подготовка демонстрации выполняется по [отдельной инструкции](docs/price-import.md). Проект XLSX-обмена ниже не входит в эту реализацию.

Акции самостоятельны. На страницах услуг используется общая карусель. Для публикации нужны дата начала и изображение карточки. Если hero_image_id отсутствует, на детальной странице используется image_id. Действует только опубликованная запись при starts_at <= now() и (ends_at IS NULL или now() < ends_at), включая выдачу по slug и вложенные списки. Последний включённый день перевести в начало следующего календарного дня в Europe/Ulyanovsk. Не менять статус таймером.

### 3.3. Работы и отзывы

| Таблица | Поля и ограничения | Дополнительные индексы |
|---|---|---|
| works | P, title varchar(120), description varchar(2000) default '', category_id → service_categories?, service_label varchar(160)?, consent B? | (category_id,position,id) |
| work_photos | work_id → works, side before/after, asset_id → media_assets, preview_recipe I >0, transform J, PK(work_id,side), UNIQUE(work_id,asset_id) | (asset_id,preview_recipe) |
| review_sources | V, provider yandex/2gis, organization_key S, city_slug S?, branch_id → branches, enabled B default true, last_attempt_at T?, last_success_at T?, last_error S?, imported_count I default 0 >=0, lease_token U?, lease_until T?, UNIQUE(provider,organization_key) | (branch_id,provider) |
| reviews | V, author varchar(200)?, body S default '', rating N? CHECK 1..5, avatar_id → media_assets?, reviewed_at T?, date_label varchar(100)?, branch_id → branches?, source_id → review_sources?, manual_provider manual/yandex/2gis?, import_key H?, content_hash H?, imported_at T, moderated_at T?, published_at T?, status pending/published/rejected/hidden default pending, deleted_at T? | UNIQUE(import_key), (imported_at DESC,id) WHERE status='published' AND deleted_at IS NULL, (status,imported_at DESC,id), (branch_id,imported_at DESC,id) |
| review_media | review_id → reviews, asset_id → media_assets, kind photo/video, O, PK(review_id,asset_id), UNIQUE(review_id,kind,position) | UNIQUE(review_id) WHERE kind='video' |
| platform_ratings | V, provider yandex/2gis/google/zoon/prodoctorov, branch_id → branches?, score N CHECK 0..5, review_count I? >=0, measured_at T, evidence S | UNIQUE(provider,branch_id) WHERE branch_id IS NOT NULL, UNIQUE(provider) WHERE branch_id IS NULL |

У draft допустимы 0, 1 или 2 строки work_photos, у published обязательны before и after, категория и минимум одна услуга. Скрытие сохраняет фотографии. Для каждой имеющейся стороны проверять отдельный asset и соответствующую версию work-preview, для отсутствующей не создавать строку. Отложенный constraint trigger на works и work_photos проверяет комплектность опубликованной работы в конце транзакции, игнорируя удалённого владельца. Защитить используемый вариант от очистки. consent хранить как есть (true, false или NULL), не требовать подтверждения в Mini App, не менять при сохранении или публикации, не подставлять значение при переносе.

Для reviews задать CHECK на две взаимоисключающие формы. Импорт требует source_id, import_key, content_hash, при этом manual_provider и branch_id NULL. Филиал и площадка получаются из источника. У ручной записи первые три NULL, manual_provider обязателен, branch_id необязателен. Это осознанное снятие текущего требования филиала в saveManualReview и moderateReview. imported_at для ручной равен времени создания. Для неудалённых обязательны автор и хотя бы одно из reviewed_at и date_label, неизвестную дату не подменять моментом импорта. published требует published_at и отсутствие deleted_at. Удалённая импортированная запись — только hidden, с очищенными персональными полями, без вложений, с обнулёнными датой, оценкой, автором и сохранённым ключом для подавления повторного появления. Ручную удалять физически. Для неудалённых обязателен текст или медиа, ограничения количества проверять под блокировкой владельца. rating поддерживает дроби. При первоначальном переносе отзыва без подтверждённой оценки оставить NULL, не показывать звёзды и не подставлять 0 или 5. Текущие ручной ввод и импорт площадок по-прежнему требуют 1..5. Такие записи публиковать только после обновления клиента. Отзывы оригинального сайта без установленной площадки переносить как manual в pending с ключом в манифесте, отдельно от импорта review_sources. platform_ratings хранит последний подтверждённый замер, evidence — основание проверки. NULL филиал означает отдельную оценку всей сети, без объединения филиальных оценок. Замеры вводит администратор вручную с указанием площадки, области, даты и основания. Не обновлять их фоновыми задачами.

### 3.4. Публикации, связи и журнал

| Таблица | Поля и ограничения | Дополнительные индексы |
|---|---|---|
| articles | P, L, type article/news, title S, summary S, image_id → media_assets?, cover_id → media_assets?, video_id → videos?, author_id → specialists?, byline J?, author_portrait_id → media_assets?, pinned B default false | UNIQUE(pinned) WHERE pinned AND status='published', (published_at DESC,position,id) WHERE status='published', (type,published_at DESC,position,id) WHERE status='published' |
| article_blocks | article_id → articles, O, kind heading/text/note/table/image/video, payload J default '{}', image_id → media_assets?, video_id → videos?, PK(article_id,position) | По FK |
| admin_audit | ID, occurred_at T default now(), actor telegram/bot/system/development, telegram_id bigint?, request_id U, action S, entity S, entity_id U, old_revision U?, new_revision U?, changes J, import_id → catalog_imports? | (entity,entity_id,occurred_at DESC), (occurred_at DESC), (request_id) |
| catalog_imports | V, actor_id bigint, file_hash H, format_version I >0, state validating/invalid/preview/applied/conflict/expired/cancelled, plan J?, plan_hash H?, report J default '{}', expires_at T, applied_at T? | (actor_id,created_at DESC), (expires_at) WHERE state='preview' |

Статья доступна с published_at <= now(). При переносе использовать byline {name,specialty} и author_portrait_id как редакционную подпись, если она отличается от профиля. CHECK запрещает сочетать author_id с ручной подписью и ручной портрет без byline. Закрепление одно на общий список, включая запланированные записи. Переключение в одной транзакции. Для blocks CHECK требует только соответствующий FK у image/video, оба NULL для текстовых блоков. Подробный формат в разделе 4. Ссылки внутри JSON не заменяют FK.

audit хранит имена изменённых полей и безопасные значения, ссылки на удалённые сущности логические, без FK. Для telegram/bot обязателен telegram_id. Из операций изменения журнала разрешён только INSERT для приложения, без токенов, файлов, текста отзывов и контактов пациентов. applied требует applied_at, preview требует plan и plan_hash. История не зависит от сохранности исходного XLSX.

Каждая следующая строка — самостоятельная таблица. Обе колонки U NOT NULL с FK, PK(левая,правая), обратный индекс (правая,левая). Для O дополнительно (левая,position,правая). Одинаковый порядок разрешён, разрешение совпадений по UUID.

| Таблица | Левая → родитель | Правая → цель | Дополнительно |
|---|---|---|---|
| specialist_specializations | specialist_id → specialists | specialization_id → specializations | O |
| specialist_branches | specialist_id → specialists | branch_id → branches | O |
| service_specialists | service_id → services | specialist_id → specialists | O |
| work_services | work_id → works | service_id → services | O |
| work_specialists | work_id → works | specialist_id → specialists | O |
| review_services | review_id → reviews | service_id → services | — |
| review_specialists | review_id → reviews | specialist_id → specialists | — |
| promotion_services | promotion_id → promotions | service_id → services | Не используется |

### 3.5. ER-диаграмма

Показаны физические таблицы. Параллельные FK к одной цели объединены в одну линию с перечислением ролей. Обязательность отдельных ролей задаёт словарь.

```mermaid
erDiagram
  media_assets ||--o{ media_variants : outputs
  branches ||--o{ branch_media : interior
  media_assets ||--o{ branch_media : photo
  media_assets o|--o{ loyalty_program : banner
  media_assets o|--o{ loyalty_offers : illustration
  media_assets ||--o{ videos : file
  media_assets o|--o{ videos : cover
  media_assets o|--o{ specialists : portrait
  videos o|--o{ specialists : intro
  specialists ||--o{ specialist_branches : assigned
  branches ||--o{ specialist_branches : hosts
  specialists ||--o{ specialist_specializations : has
  specializations ||--o{ specialist_specializations : tag
  service_categories ||--o{ services : groups
  media_assets o|--o{ services : card_hero
  videos o|--o{ services : demo
  services ||--o{ service_specialists : offered
  specialists ||--o{ service_specialists : provides
  service_categories o|--o{ service_categories : parent
  media_assets o|--o{ promotions : card_hero
  promotions ||--o{ promotion_services : includes
  services ||--o{ promotion_services : promoted
  service_categories o|--o{ works : groups
  works ||--o{ work_photos : pair
  media_variants ||--o{ work_photos : preview
  media_assets ||--o{ work_photos : original
  works ||--o{ work_services : shows
  services ||--o{ work_services : result
  works ||--o{ work_specialists : credits
  specialists ||--o{ work_specialists : performs
  branches ||--o{ review_sources : location
  branches o|--o{ platform_ratings : scope
  branches o|--o{ reviews : manual
  review_sources o|--o{ reviews : imports
  media_assets o|--o{ reviews : avatar
  reviews ||--o{ review_media : attaches
  media_assets ||--o{ review_media : file
  reviews ||--o{ review_services : mentions
  services ||--o{ review_services : subject
  reviews ||--o{ review_specialists : mentions
  specialists ||--o{ review_specialists : subject
  specialists o|--o{ articles : author
  videos o|--o{ articles : featured
  media_assets o|--o{ articles : card_cover_author
  articles ||--o{ article_blocks : contains
  videos o|--o{ article_blocks : embeds
  media_assets o|--o{ article_blocks : picture
  catalog_imports o|--o{ admin_audit : batch
```

### 3.6. Целостность и конкуренция

1. По умолчанию ON DELETE RESTRICT, идентификаторы неизменяемы. CASCADE только от владельца к branch_media, work_photos, review_media, article_blocks, левым сторонам таблиц связей и от media_assets к variants после очистки объектов. На правой стороне сначала явно отвязать или заменить ссылки. Категорию с дочерними записями, источник с отзывами и занятый файл удалить нельзя. Вернуть 409 с количеством зависимостей по типу. Скрытие обратимо, связи сохраняются.
2. READ COMMITTED с SELECT FOR UPDATE владельца и сравнением revision. Блокировки нескольких строк брать в едином порядке по таблице и UUID, после ожидания повторять проверки. В одной транзакции менять поля, дочерние наборы, revision, updated_at и audit. Любое изменение связей обновляет версию левого владельца, включая XLSX. При конкуренции вставок опираться на UNIQUE. Ограниченно повторять всю транзакцию после 40001/40P01, без внешних эффектов внутри.
3. Для привязки файла блокировать media_assets и проверять ready, тип, права, профиль. Для последней отвязки установить expires_at, при привязке очистить. Проверки формы J на уровне БД через jsonb_typeof, обязательные ключи и CHECK с IS TRUE, подробные схемы и ограничения строк на входе всех каналов. Межстрочные правила публикации проверять после изменения связей до COMMIT.
4. Видимость вычислять на чтении. Скрытая категория скрывает поддерево. Позиция с несколькими размещениями остаётся доступной через видимые категории. Исключать скрытые вложенные записи, не раскрывать их названия через фильтры, подписи и медиа. Работа без видимой категории или видимой услуги исключается. При скрытии филиала отзывы остаются без адреса, при скрытии автора убрать профиль. Скрытое видео убрать из слота или блока. Не публиковать запись с отсутствующим обязательным файлом. Для публикации нужны изображения карточки и детали у статей, изображение акции, у процедур достаточно одного изображения с fallback, консультации могут обходиться без него. Опциональные связи не блокируют остальные материалы.

## 4. Форматы редакторов и импорт отзывов

**Работы.** В Mini App можно сохранить пустой черновик, добавить любую сторону первой и удалить сторону до публикации. Сравнение доступно при наличии пары. Для каждой загруженной стороны transform хранится на стороне работы, не на оригинале.

```json
{"offsetX":0,"offsetY":0,"scale":1,"rotation":0}
```

Четыре конечных числа без округления. Смещения от центра в долях ширины рамки 10:7 по обеим осям. Центр в долях кадра (0.5+offsetX, 0.5+offsetY/0.7). Угол от −180 до 180 градусов, масштаб от minimumScale до 16. Для показа применять imagePlacement, для жестов constrainTransform, на сервере fillsFrame из shared/work-frame.mjs с реальными размерами соответствующего preview, допуск 1e-8. Не пересчитывать по EXIF-оригиналу. Не запекать кроп вместо сохранения параметров. Сохранить выбор стороны, режимы сравнения, перетаскивание, масштаб, поворот, сброс и замену. При замене сбрасывать только соответствующую сторону, проверять наличие пары при публикации. При изменении рецепта оставлять прежнее превью до подтверждения эквивалентности.

**Статья.** В Mini App тип не выбирают. Новые записи получают type=article, при изменении тип сохраняется. Поля записи title, description (анонс), published (дата по Ульяновску), pinned, imageId, coverId, authorId, videoAssetId, previewId и sections. Для отдельной обложки, автора, видео и его превью допустим null. В редакторе доступны заголовки разделов, текст, заметки и таблицы. Варианты image и video внутри разделов остаются резервом схемы и не принимаются редактором.

[Контракт видеоблоков и изображений](docs/stage10.md#видео) расширяет sections. В API sections передаются как упорядоченные секции с title и blocks. При записи заголовок превращается в heading с payload {text}, затем следуют блоки до следующего heading. На чтении восстановить секции. Первая строка heading, в секции минимум один блок. Предлагаемые лимиты — 200 строк блоков включая заголовки, 512 КиБ JSON на статью, до 20 колонок и 100 строк в таблице.

| kind | payload | Отдельная ссылка |
|---|---|---|
| text | {text} | — |
| note | {heading,text} | — |
| table | {columns:string[],rows:string[][]}, все строки ширины columns | — |
| image | {alt,caption?} | imageId |
| video | {caption?} | videoId |

Только plain text, закрытый набор ключей и типов, без HTML, произвольных URL, iframe, CSS, JS и указаний раскладки. Рендер через фиксированные React-компоненты с текстовыми узлами. Для изображений обязательный alt. Сервер проверяет ссылки и доступность, клиент не использует dangerouslySetInnerHTML. SEO и серверный рендеринг вынесены на отдельный будущий этап. Поля seo_title, seo_description и og_image_id зарезервированы для него, сейчас не создавать их и не включать в DTO.

**Отзывы.** Для review_sources сохранить parser.sourceLocation и канонические URL. organization_key содержит номер организации, city_slug обязателен только для 2ГИС и равен NULL для Яндекса, адрес строится адаптером. Не добавлять external_id и source_url. Для стабильности использовать историческое имя источника provider + '-' + номер, без города. Проверять уникальность номера внутри площадки при регистрации, включая разные варианты города. Входной идентификатор от парсера живёт только в памяти.

- import_key = SHA256(историческое имя + ':' + идентификатор парсера) в байтах. Сохранить fallback парсера SHA256(author + перевод строки + исходная дата) в hex. При совпадении нескольких разных строк с одним fallback в пакете не перетирать их, вернуть конфликт для разбора до сведения в Map. Ошибки распознавания дат сохранять в date_label.
- content_hash — прежний SHA256(JSON.stringify(row)) с прежним порядком ключей ParsedReview, до переноса аватара в MinIO. Зафиксировать тестовыми векторами. Совпадение не меняет ничего, включая rejected. Изменение обновляет исходные поля, сохраняет первоначальный imported_at и редакционные связи, сбрасывает moderated_at и published_at, возвращает pending. Новые записи pending. Отсутствие на странице не удаляет отзыв. Удалённые ключи пропускать.
- Импорт брать по lease источника, ручной и фоновый запуск используют один путь. Адреса только от адаптеров, ограничить время, редиректы и сетевой доступ Chromium, блокировать внутренние адреса, ограничить загрузку аватаров проверенными хостами. Сеть вне транзакции. При записи повторно проверить токен, enabled и версию источника, заблокировать совпавшие отзывы, выполнить пакет, статистику и audit атомарно. При сбое отдельной командой записать ошибку и освободить свою аренду, не очищать старые результаты. Возвращать received, added, changed, skipped, conflicts.
- Импортированный текст, оценка и автор доступны только для чтения, разрешены модерация, связи, скрытие и удаление. Для исправления фактического текста использовать ручную публикацию после скрытия оригинала. Изменение этого правила требует решения владельца. Ручной отзыв допускает указание площадки без превращения в импортированный. Сохранить лимиты по умолчанию 10 фото, одно видео, 10 000 символов ручного текста, до 20 000 у парсера, имя по умолчанию «Отзыв пациента». Пустой текст допустим с вложением.

## 5. Медиа

Один экземпляр Express и закрытый MinIO. Администратор отправляет один файл как бинарное тело запроса после авторизации Telegram. Работы, отзывы и редакторы видео используют общее хранилище. Применённая шестая миграция остаётся в истории. Новые записи не используют uploading и поля upload_*.

### Видео в Mini App с миграции 1797465627000

- Запись врача принимает `vkVideo` или `videoAssetId`, обложку `videoCoverId`. При снятии отметки врача существующая привязка сохраняется, публичные видео и обложка скрываются. Статья использует `vkVideo` или `videoAssetId` и `previewId`. Ручной отзыв использует `vkVideo` или `video` (UUID файла) и `videoCoverId`. Для снятия привязки передают null для обоих источников и обложки.
- Видеоблок статьи и элементы списка `clips` аппарата содержат `kind: "video"`, один из `vk`, `assetId`, `videoId` (медиатека) и необязательный `coverId`. У аппарата сохраняется поддержка прежнего массива `videoIds`. Два списка в одном запросе запрещены. Обложка размещения имеет приоритет над обложкой медиатеки.
- Публичные URL указывают на готовый MP4 или каноническую страницу VK. Поле `videoCover` у врача, `preview` у статьи и `cover` у блока, отзыва или аппарата содержат адрес WebP или null. У внешнего видеоотзыва `video.vk` совпадает с `video.url`, метаданных локального файла нет. Плеер VK создаётся в VideoDialog только по действию посетителя.
- В `POST /api/admin/v1/media` для видео можно передать параметр запроса `editor`. Например, `doctor:new`, `review:<uuid>`, `article:<uuid>`, `block:<uuid>:0:1` или `equipment:<uuid>:0`. Метка помогает восстановить форму и не даёт прав доступа. Ответ 202 означает сохранение исходника и постановку в очередь.
- `GET /api/admin/v1/media/video-jobs?editor=…` возвращает до 50 последних несвязанных файлов загрузившего пользователя по указанной метке и её дочерним позициям. В items передаются assetId, editor, revision, createdAt, errorCode и phase. Для видео phase различает queued, processing, ready, failed. Состояние хранения processing охватывает ожидание и работу. Фазу работы определяют по PID и активной блокировке PostgreSQL. После привязки метка очищается в транзакции записи.
- `POST /api/admin/v1/media/:id/retry` требует If-Match с актуальной revision в кавычках. Только владелец неудавшейся загрузки может вернуть задание в очередь (202). Чужой файл даёт 404, отсутствие версии 428, конфликт версии 412, недопустимое состояние 409. Права проверяются на каждом запросе.
- Кодирование последовательно, на всю очередь одна сеансовая блокировка PostgreSQL. Загрузка и FFmpeg работают вне SQL-транзакций. Перед приёмом видео и перед обработкой проверяется запас в 4 ГиБ. При нехватке места загрузка получает 507. Состояние очереди сохраняется при перезапуске приложения. На staging фоновая очистка отключена, временные файлы удаляются независимо от неё.

### Приём и обработка

- Отдельный UUID на запрос. До двух одновременных передач во временные каталоги на диске, контроль фактического размера и SHA-256 в потоке. Имена и типы из запроса не определяют ключ или формат. Не более 15 МиБ и 40 Мп для статических JPEG/PNG/WebP, 300 МиБ, 10 минут и 3840×2160 с учётом ориентации для MP4/MOV.
- Sharp проверяет и декодирует фото до сохранения. work получает work-preview и thumb (прежняя геометрия, WebP 1920 и 360), review получает только work-preview. portrait получает один прозрачный WebP до 1440 по ширине, article и interior один WebP до 1920. card и price получают image до 1920 и thumb до 360 для прайса. Без увеличения. Видео video и review-video получает один playback MP4 H.264/AAC с faststart. Превью видео существующий плеер берёт из ролика.
- Оригинал originals/{id}/source и варианты variants/{id}/{profile}/1.{ext} записывать в MinIO вне SQL-транзакций. Изображение с вариантами фиксировать одной транзакцией. Видео после проверки FFprobe регистрировать в processing с SHA-256. Один последовательный цикл FFmpeg возобновляет processing после старта. Перед обработкой сверять хеш. Зарегистрировать выход и ready атомарно. Ограничить повторы, после исчерпания установить failed.
- Ответ только после COMMIT. При неизвестном результате записи не удалять объекты. Ежечасная сверка удаляет только известные по форме бесхозные ключи старше 12 часов после проверки БД. При недоступности БД очистка прекращается. Сохранить media_in_use, защиту после отвязки, deleting и общую блокировку GC с backup. Незавершённые локальные передачи после перезапуска не возобновляются.

### Доступ

Приватный GET/HEAD через Express после авторизации. Владелец загрузки видит состояние и готовые варианты, оригинал доступен только как вложение с аудитом. Для нативного плеера временное разрешение только на чтение конкретного playback в пределах действующей сессии. Публичный GET/HEAD проверяет связь с опубликованным владельцем и допустимый вариант перед отправкой или 304. Поддержать Range, If-Range, 206 и 416. Не выдавать оригиналы публично. Для работ, отзывов и частных ответов private, no-store.

## 6. HTTP API

### Совместимость и доступ

Оставить /api/booking с {requestId,name,phone,comment,consent,privacy} → 200 {ok:true}, без новой БД. Сохранить /api/admin/session → {mode,expiresIn}. Проверять Authorization: tma <initData> до чтения тела, как в admin/auth.ts, HMAC-SHA256, timingSafeEqual, отказ при дублях ключей, возрасте ≥3600 с, будущем более 30 с и отсутствии пользователя в allowlist. Возвращать проверенный ID во внутреннем контексте для аудита. Не доверять initDataUnsafe и ID из JSON. См. [проверку Telegram Mini Apps](https://core.telegram.org/bots/webapps#validating-data-received-via-the-mini-app). Dev только NODE_ENV=development с ADMIN_DEV_MODE=1 на loopback. HTTPS, same-origin, ограничение частоты по IP и администратору, доверие только настроенному прокси. Все администраторы имеют одинаковые полномочия.

Работы и отзывы обслуживаются через API v1. /api/booking и /api/admin/session остаются действующими. Отзывы используют branchId. Для выбора адреса доступны опубликованные филиалы. Скрытие убирает адрес из публичных отзывов. Удаление блокируется при наличии ссылок из отзывов или их источников.

### Новое публичное API

База /api/v1. GET, JSON camelCase, идентификаторы UUID, деньги целым числом копеек, Telegram ID строкой. Для длинных списков применять только page (от 1), pageSize (1..100, по умолчанию 24) → {items,total,page,pageSize}, один снимок для total и items. Небольшие справочники, филиалы, замеры и вложенные списки отдавать целиком как {items} либо массив в составе владельца. Сортировка по индексам раздела 3, отзывы по importedAt DESC,id, статьи по дате с отдельным pinned на первой странице, исключённым из total и основного списка. q до 100 символов, параметризованный ILIKE с экранированием wildcard. Фильтры объединять AND через EXISTS без размножения строк.

| GET | Параметры и результат |
|---|---|
| /branches, /branches/:slug | Контакты, карта, график, маршруты и упорядоченные interiorPhotos[] |
| /specializations, /specialists, /specialists/:id | branchId, specializationId, serviceId, q. ФИО, описание, теги, филиалы, portrait, portraitWidth, faceCenter, homePortrait, video |
| /service-categories, /services, /services/:slug | Фильтры списка услуг categoryId, specialistId, branchId, q. |
| /catalogue | Услуги с категориями, ценами, фотографиями, специалистами и филиалами. Страницы /services/:slug используют тот же снимок. |
| /showcases | Списки home, catalogue и menu с независимым порядком. |
| /prices, /services/:slug/prices | Вложенные категории и видимые тарифы, весь прайс либо подборка страницы. |
| /price-categories, /price-items | Категории либо позиции в items. Индивидуального публичного URL позиции нет. |
| /loyalty | Опубликованная программа program с тремя картами, реферальным блоком, двумя плашками и список опубликованных предложений offers |
| /loyalty/offers/:slug | Заголовок, описание, условия, изображение, points и medicalCode. При скрытой программе 404 |
| /works, /works/:id | categoryId, serviceId, q. title, description, categoryId, category, service (названия из каталога), before и after с src, width, height, transform |
| /reviews | Опубликованные отзывы. Клиент фильтрует по serviceIds и specialistIds. Контракт в REVIEWS.md |
| /platform-ratings | branchId либо сетевой уровень при отсутствии. provider, score, reviewCount, measuredAt |
| /promotions, /promotions/:slug | Общая подборка действующих акций и отдельная акция по slug. Для недоступной акции ответ 404 |
| /videos, /videos/:id | Опубликованные самостоятельные видео, title, description, playback, cover, durationMs. Никаких вложений отзывов по умолчанию |
| /articles, /articles/:slug | q, sort=newest/oldest. Без page возвращаются все карточки для карусели. При page каталог по умолчанию содержит 4 карточки, без учёта закреплённой записи, кроме поиска. Ответ содержит items, total, pinned. Деталь добавляет author, sections и next |
| /media/:ownerType/:ownerId/:assetId/:profile/:recipe.:ext | GET/HEAD по закрытому списку владельцев и допустимых профилей, проверка из раздела 5. ownerType — branches, works, reviews, specialists, services, promotions, loyalty, offers, articles, videos. Рецепт 1, расширение webp или mp4 |

Списки филиалов возвращают {items} по position, затем по убыванию createdAt и по id. Административный список поддерживает status и q. Для POST /api/admin/v1/branches обязательны slug, address, phone, mapUrl. Обычный PUT передаёт все поля контактов и position, кроме метаданных, статуса и галереи. Часовой пояс фиксирован. PATCH /branches/:id/status принимает только {status}. Состав и порядок interiorPhotos задаёт PUT /branches/:id/media. Публичный GET /api/v1/branches/:slug показывает только опубликованный филиал.

Базовая карточка содержит id и slug при наличии, ссылки на соседей краткие {id,title,slug?}, без рекурсии. Media = {id,url,width,height,mime,srcSet?}. У работы src соответствует url. Списки не включают тяжёлые блоки. Публичный ответ строится по allowlist, без revision, служебных дат импорта, consent, ошибок и ключей. Не кешировать ответы за границей начала или конца действия. Отсутствующая или скрытая запись → 404.

Специалисты и специализации используют /api/v1 и /api/admin/v1. Публичный список специалистов содержит portrait и video (URL или null), tags, specializationIds и branchIds опубликованных филиалов. Специализации видны при наличии опубликованного специалиста. Для записи специалиста используются portraitId и videoAssetId готовых загрузок с purpose=portrait и video. Портрет обязателен при публикации. Один загруженный ролик принадлежит одной карточке, его запись videos использует UUID карточки и меняет статус в той же транзакции. При снятии ролика запись удаляется, свободные файлы подлежат штатной очистке. Не использовать такие записи как самостоятельные видео других разделов. Статус специализациям не назначается.

### Административное API

База /api/admin/v1 под тем же middleware. Ресурсы branches, specialists, specializations, service-categories, services, works, reviews, promotions, videos, articles, platform-ratings. Для каждого GET /resource со status, q, фильтрами публичного списка и пагинацией для длинных списков, GET /resource/:id → полная запись с revision, POST /resource → 201, PUT /resource/:id → 200, DELETE /resource/:id → 204. Для справочника специализаций и замеров нет статуса, их видимость определяется использованием и областью. Для P PATCH /resource/:id/status с {status,publishedAt?} → 200, для отзывов отдельная модерация. Новые записи draft либо pending. Допустить клиентский UUID v4 при создании для повторной отправки, при совпадении вернуть 409 и ссылку на существующую запись. Для публикации статьи допускается будущая дата, остальные P получают серверное время. Скрытие сохраняет данные и исключает из выдачи. После первой публикации попытка сменить slug → 409 SLUG_LOCKED даже после скрытия. slugLocked доступно только для чтения.

Тело PUT полное, по полям словаря в camelCase, исключая ID, метаданные V, статус, служебные поля, вычисляемые значения. NULL явный, неизвестные поля запрещены. Связи списком UUID в порядке отображения с position по индексу. У specialists specializationIds, branchIds, у services specialistIds, у works serviceIds, у reviews serviceIds, specialistIds. Акции принимают title, cardTitle, description, amount, oldAmount, startsOn, expires, imageId, heroImageId и position. Обе даты в формате YYYY-MM-DD включительно. Поле combined задаёт исходную композицию и недоступно для редактирования. Для подтверждения публикации в предпросмотре работы POST и PUT также принимают status с проверкой готовности в той же транзакции. Работы принимают before/after {assetId,transform} либо null для пустой стороны черновика. Отсутствие пары при публикации → 422 с указанием стороны. consent исключён из записи через Mini App. Отзывы принимают text вместо body, photoIds и videoAssetId, статьи sections по разделу 4. Импортированные отзывы изменяются только специальными операциями.

Ответ с ETag в кавычках по revision. Для мутаций существующих записей обязателен If-Match, отсутствие 428, несовпадение 412 с currentRevision. Старые адаптеры сохраняют 409. В интерфейсе показать конфликт и свежую версию без потери локальной формы. Для создания и команд без текущего ресурса If-Match не нужен.

| Дополнительный путь | Операция |
|---|---|
| GET, PUT /loyalty, PATCH /loyalty/status | GET возвращает program и offers всех статусов. Для программы используются title, description, cards, referral, details, imageId. Первое сохранение с If-None-Match: *, затем If-Match. Статус по правилам P. POST /loyalty/offers, GET, PUT, DELETE /loyalty/offers/:id, PATCH /loyalty/offers/:id/status и PATCH /loyalty/offers/order |
| PUT /branches/:id/media | {assetIds:[…]} в нужном порядке, If-Match филиала. Добавить, убрать или переставить готовые фото одной транзакцией. Отказать при дублях. Вернуть обновлённый филиал и ETag. Обычный PUT филиала галерею не меняет |
| GET /reviews/config | Лимиты загрузок и текста |
| GET, POST /reviews/sources | Список со статистикой, регистрация по {url,branchId} |
| PATCH /reviews/sources/:id, POST /reviews/sources/:id/import | {enabled}, ручной запуск → 200 со статистикой либо 409 при параллельном запуске |
| PATCH /reviews/:id/status, PUT /reviews/:id для импортированных записей | {status} из четырёх состояний, {serviceIds,specialistIds}. published устанавливает publishedAt, остальные сбрасывают |
| POST /media?purpose=work | Бинарное тело, необязательный fileName в query. 201 для ready, 202 для processing. Ответ {assetId,state,revision,bytes,width,height}. Допустимые назначения перечислены в §5 |
| GET /media/:assetId | Состояние, размеры, варианты, ошибка, ETag по revision |
| GET /media/:assetId/:profile | Приватный вариант или original |
| POST /media/:assetId/access | Временный URL для нативного видеоплеера |
| DELETE /media/:assetId | Отмена свободного ready или failed с If-Match, 204 после фиксации удаления |
| GET /audit | Фильтры entity, entityId, actorId, from, to, только чтение |
| /catalog/export, /catalog/imports | Контракты раздела 7 |

Ошибки новых путей — {error:{code,message,fields?,requestId,currentRevision?}}. 400 синтаксис, 401 UNAUTHORIZED/EXPIRED, 403 FORBIDDEN, 404 NOT_FOUND, 409 IN_USE/DUPLICATE/BUSY, 412 STALE_REVISION, 413 FILE_TOO_LARGE, 415 INVALID_MEDIA, 422 VALIDATION_FAILED, 429 с Retry-After, 500 INTERNAL, 503 DEPENDENCY_UNAVAILABLE. Лимиты JSON до парсинга, раздельные binary routes. Централизованный middleware после маршрутов, без SQL, stack и внутренних путей в ответах. Журналировать requestId, результат и длительность, без тела запросов и Authorization.

## 7. XLSX каталога — отдельный будущий этап

GET /catalog/export → application/vnd.openxmlformats-officedocument.spreadsheetml.sheet, полный согласованный снимок в REPEATABLE READ, включая скрытые строки. Книга формата 1, технические названия столбцов постоянны. UUID, коды и slug строго текстовые. Денежные столбцы в рублях с двумя десятичными знаками. Даты строками ISO с зоной. Не экспортировать секреты и временные ссылки.

| Лист | Столбцы |
|---|---|
| Meta | formatVersion, exportedAt, environmentId |
| ServiceCategories | id, revision, clientKey, parentRef, slug, title, position, status |
| Services | id, revision, clientKey, categoryRef, isLanding, slug, title, cardTitle, summary, description, indicationsJson, contraindicationsJson, mechanism, detailsJson, medicalCode, amountRub, oldAmountRub, cardImageId, heroImageId, videoId, position, status |
| ServiceRelations | serviceRef, relatedRef, serviceRevision, relatedRevision, position, action |

- Точное преобразование рублей для XLSX без Number и округления. Экспорт из целых копеек через целочисленное деление на 100 и остаток с двумя цифрами, например 699950 → «6999,50». Записывать как текст для сохранения всего диапазона M. Принимать текст или исходную десятичную запись числовой ячейки из XML до преобразования в float. Допустить целые рубли или одну-две цифры после запятой либо точки. Копейки = BigInt(рубли) × 100 + BigInt(дробь, дополненная справа до двух знаков). Проверять диапазон M, отклонять отрицательные значения, экспоненты, формулы, лишние знаки и неоднозначные разделители. Пусто = NULL, «0,00» = 0. Применять ко всем суммам, включая варианты, верхнюю границу и предпросмотр. Для размещений ключ — пара ссылок, для варианта — позиция прайса и номер варианта. Только явные upsert/unlink, версия владельца обязательна для существующих позиций. Проверять матрицу цен и отсутствие циклов категорий по итоговому состоянию. Баллы в этот обмен не входят.
- Для существующей записи обязательны id и revision. Неизвестный UUID — ошибка. Для новой оба пусты, уникальный clientKey обязателен, ссылка внутри книги @clientKey с проверкой типа листа. При preview назначить UUID один раз. Для пары ключом служат две ссылки, действие upsert или явное unlink. Отсутствие строки никогда не удаляет объекты и связи. Скрытие только явным status. Пустая ячейка nullable означает очистку, отсутствие обязательной колонки — ошибка формата. Связи со специалистами не входят в книгу и сохраняются.
- POST /catalog/imports с бинарным XLSX → 202 {id,state}. Создать catalog_imports, вычислить хеш потока, проверить структуру ZIP, формат, заголовки и типы. Предлагаемые пределы 10 МиБ, 100 МиБ распакованных данных, 20 000 строк суммарно, 32 767 символов в ячейке. При превышении размера JSON при экспорте вернуть точную ошибку, не обрезать. Исключить макросы, формулы, внешние отношения, DTD, внедрённые объекты и архивы с обходом путей. Экспортировать текст как строковые ячейки, без вычисления формул. После проверки удалить временный файл. Прерванное validating помечать invalid с возможностью повторной загрузки.
- Валидировать дубли UUID, clientKey, slug и пар, запрет изменения slug после первой публикации, отсутствующие ссылки, версии, диапазоны, JSON по схемам API, медиа и соотношение старой и текущей цен. Повтор кода допустим. Название и совпадение нормализованных кодов — предупреждение, без автоматического слияния. Не создавать повторно новые строки из той же применённой книги, показывать предыдущую операцию по хешу. Повтор одинаковой операции с одним id возвращает прежний результат.
- GET /catalog/imports и /catalog/imports/:id → история и предпросмотр с created, updated, unchanged, linked, unlinked, hidden, diff по полям, предупреждениями и ошибками {sheet,row,column,code,message}. GET /catalog/imports/:id/report → XLSX с ошибками. Хранить нормализованный план, версии затронутых строк и ссылок, SHA-256 канонического плана, автора и срок 24 ч. Ошибка хотя бы одной строки исключает применение. POST /catalog/imports/:id/cancel отменяет preview.
- POST /catalog/imports/:id/confirm с {planHash} и If-Match версии импорта, только автор. Под блокировкой импорта проверить срок, состояние, хеш и версии из файла и снимка preview, включая зависимости и левую сторону связей. Неизменённые строки не перезаписывать. В SERIALIZABLE применить категории, услуги, позиции и явные операции со связями, проверить итоговые публикации, изменить revision каждого затронутого владельца один раз, записать аудит и applied с результатом в том же COMMIT. При конфликте откатить весь пакет, отдельно зафиксировать conflict с адресами строк, потребовать новый preview. Два подтверждения не создают дубли. После срока удалить plan, сохранить сводный отчёт и аудит по согласованному сроку.

## 8. Эксплуатация

**Compose.** app (сборка frontend/dist и backend/dist, runtime Node, FFmpeg, Chromium для импорта, непривилегированный пользователь, ограниченный tmp), postgres и minio с раздельными постоянными томами, одноразовые init-bucket и migrate. Зафиксировать версии и digest после проверки. Доступ извне только через TLS-прокси приложения. SQL, консоль и внутренний S3 endpoint во внутренней сети. MinIO доступен только внутри сети Compose. Потоковые запросы принимает Express. Не запускать вторую копию бота. Healthcheck зависимостей, ожидание завершения init, повтор подключения при временных сбоях. Сохранить GET /health для процесса, добавить /ready для БД, версии миграции и bucket. При отказе медиа не блокировать независимый booking на уровне прокси. При SIGTERM прекратить приём задач, остановить polling, завершить запросы, освободить пул и дочерние процессы.

**Окружение.** Сохранить BOT_TOKEN, ADMIN_TELEGRAM_IDS с текущим fallback ADMIN_TELEGRAM_ID, MINI_APP_URL, NODE_ENV, ADMIN_DEV_MODE, HOST, PORT, STORAGE_DIR на переход, REVIEWS_CHROMIUM_PATH, REVIEWS_IMPORT_HOURS (0 выключено, по умолчанию 0), REVIEW_PHOTO_BYTES, REVIEW_VIDEO_BYTES, REVIEW_MAX_PHOTOS, REVIEW_TEXT_LENGTH. В целевой конфигурации и при отсутствии переменной по умолчанию 0. Положительное значение явно включает расписание, ручной запуск доступен независимо от него. Добавить DATABASE_URL, MIGRATION_DATABASE_URL для миграций и восстановления, BACKUP_DATABASE_URL для чтения при резервном копировании, PG_POOL_MAX, MINIO_ENDPOINT, MINIO_PORT, MINIO_USE_SSL, MINIO_BUCKET, MINIO_ACCESS_KEY, MINIO_SECRET_KEY, MEDIA_TMP_DIR, BUSINESS_TIMEZONE=Europe/Ulyanovsk, CATALOG_ENVIRONMENT_ID. Проверять при старте, секреты из secret-файлов окружения, без VITE_ и Git. Настроить лимиты и таймауты прокси под текущие 15 минут запроса и выбранный размер видео.

**Наблюдаемость.** Отслеживать задержки и ошибки API, загрузку пула, возраст старейшей задачи, повторы/failed, место в tmp и bucket, недостающие объекты, последний успешный импорт и возраст проверенной копии. Коррелировать журнал и audit по requestId.

**Расширенная сверка на этапе эксплуатации.** Сопоставлять инвентарь PostgreSQL и MinIO, включая варианты и незавершённые операции. Неизвестные ключи изолировать только после льготного срока и повторной проверки активных операций. Пропавший вариант восстановить из оригинала, потерю оригинала считать инцидентом и восстановить из копии. При недоступной БД исключить удаление.

**Копирование.** Ежедневный комплект хранить во внешнем хранилище. Предварительные цели RPO 24 ч и RTO 4 ч. Ежедневно приостановить физический GC, получить согласованный pg_dump и manifest ключей с SHA-256 из одного экспортированного снимка PostgreSQL. Ключи неизменяемы. Скопировать все указанные объекты, проверить контрольные суммы и полноту, только после этого отметить комплект пригодным и снять паузу GC. Оригиналы processing входят в manifest v1 с момента регистрации, даже до создания варианта. Разные ключи с одинаковым SHA-256 восстанавливать независимо. Отдельно копировать роли, версии образов, конфигурацию и защищённые ключи восстановления. Шифрованное хранилище вне хоста, предварительно 7 дневных и 4 недельных копии. При меньшем RPO потребуются WAL и соответствующее версионирование объектов.

**Восстановление.** Изолированный контур без отправки Telegram и фоновых задач. Развернуть совместимые версии, закрытый bucket, права, восстановить БД и объекты одного комплекта, проверить FK, количества, хеши, ссылки из блоков и обе стороны опубликованных работ. Возобновить обработку медиа по состоянию БД, снять просроченные аренды источников отзывов, проверить воспроизведение, недоступность оригиналов и черновиков, заново построить недостающие производные. Затем переключить трафик и включить один экземпляр бота и задачи. Ежеквартальная репетиция с замером RTO. Копии на тех же томах не считать резервом.

## 9. Перенос данных и frontend

1. **Инвентаризация.** Зафиксировать commit, фактический STORAGE_DIR, защищённую копию JSON и файлов до запуска конвертеров. Подготовить версионированный манифест соответствий старый ключ → UUID, путь → хеш → asset, отчёт пропусков и неоднозначностей. Для повторного прогона использовать тот же манифест и UPSERT только по подтверждённым ключам и исходным версиям. Не запускать побочные эффекты чтения legacy на единственной копии. Зафиксировать также предоставленный снимок оригинального сайта с датой получения и контрольными суммами. Первоначальный импорт проводить отдельно от XLSX по адаптеру фактического формата.
2. **Филиалы.** Однократный перенос через backend/scripts/import-branches.mjs вместо общего UPSERT. Приоритет list.json → индивидуальный файл → defaultContacts. Исключить согласованную тестовую запись. Сохранить строковые ID как slug. Все пять кадров относятся к Аблукова, первым идёт прежний центральный кадр. Проверить поля, порядок, SHA-256 оригиналов и вариантов. Повторный запуск только сверяет результат после branch.import.
3. **Медиа.** Сначала оригиналы и существующие варианты с проверкой формата и хеша, затем владельцы. Не считать uploads, trash и временные каталоги опубликованными. У frontend-ресурсов при отсутствии исходника сохранить лучший доступный файл с отметкой в манифесте. Не выдавать его за исходную фотографию. Не импортировать заглушки видео как видеозаписи.
4. **Первоначальный импорт с оригинального сайта.** Сначала пробный разбор без записи, затем отчёт по источникам, дублям, отсутствующим данным, конфликтам с локальными редакциями и старым URL. Сопоставлять по стабильному ключу источника или подтверждённому URL из манифеста. Из предоставленных материалов перенести категории, услуги и консультации, прайс, специалистов, программу лояльности и бонусные предложения, акции, видео, статьи и новости, затем связи. Для денежных значений применять точный разбор §7, для баллов отдельную целочисленную проверку. Сохранять подтверждённые slug, статусы и порядок. При неизвестном статусе оставлять черновик. Не выводить цену, главную позицию, связи или даты из похожих названий и примеров TS. Неполные строки, нарушающие обязательные ограничения, оставить в отчёте до получения данных. После разбора конфликтов применять согласованные группы транзакционно с аудитом. Повторный запуск на том же снимке не создаёт дубликатов, не перезаписывает новые версии и не удаляет отсутствующие строки. Сверить количества, суммы по позициям, ссылки и публикации с источником. Источники и критерии — [ORIGINAL_SITE_IMPORT.md](ORIGINAL_SITE_IMPORT.md). Не заменять дизайнерские и действующие медиа без отдельного согласования.
5. **Работы.** Бот и Mini App используют единое хранилище. Временные этапы диалога не публиковать. Три тестовые работы в файловом хранилище оставить без переноса и удаления.
6. **Отзывы.** Перенести sources и состояние импорта, при отсутствии файла учитывать defaults версии 2. Сохранить UUID ручных записей, для импортированных создать UUID и декодировать старый 64-символьный hex id в import_key, contentHash аналогично. Проверить соответствие источнику. Сохранить исходную дату при неоднозначности, статусы, revision, авторов, аватары и вложения. Проверить повтор теми же разобранными строками без сетевого импорта. Замеры вносить вручную через Mini App. Проверить, что импорт не запускается автоматически без явной настройки.
7. **Переключение.** Репетиция на копии, сравнение количества по статусам, списков ID, сортировок, цен, ссылок, хешей и текущих DTO. Во время финального переноса остановить запись соответствующего модуля, включая бот, импорт и GC, догрузить изменения, повторить сверку. Переключать чтение и запись одного модуля вместе, без постоянной двойной записи. До разрешения изменений возможен возврат к старому хранилищу. После появления новых записей сначала заморозить ввод и согласовать обратный перенос по журналу и снимку, при несовместимых данных исправлять вперёд. Не затирать БД старой копией.
8. **Frontend.** Подключать оба клиента в рамках каждого раздела по §10. В features оставлять загрузчики и DTO, в app — композицию и разрешение slug. Заменить индексы консультаций и фильтры по тексту на ID. Для ServicePage запрашивать связанные работы, отзывы и специалистов. Не заменять пустой успешный результат старыми карточками. В Vite проверить proxy для /api/v1. Сохранять существующую геометрию, мобильную версию, lazy loading, интервалы и восстановление после ошибок. Удалять старые адаптеры только после перехода всех потребителей и периода отката. Галерею переключать вместе с филиалом. Для /loyalty и /loyalty/:slug заменить статические bonusPrices, bonusLinks, loyaltyOffer и карту изображений на данные API, с сохранением маршрутов и оформления.

## 10. Этапы реализации и приёмка

С этапа 4 единица поставки — один раздел. Проверить схему PostgreSQL, реализовать API, подключить Mini App и публичный сайт, перенести данные из защищённой копии и сверить результат. Проверить полный цикл редактирования, публикацию, скрытие, доступ к медиа и удаление. Отключать старый API после проверки и переключения всех потребителей. Исходники переноса сохранить для отката. Только затем переходить к следующему разделу.

| Этап | Результат и проверяемые условия завершения |
|---|---|
| 1. Контракты и маршруты | Тесты существующих API и авторизации, прямой GET каждой группы, отдельный /admin/, 404 для неизвестных API и ресурсов. Booking сохраняет тело, дедупликацию и отправку |
| 2. PostgreSQL и эксплуатация | Compose на чистом окружении, миграции с нуля и обновление, минимальные права, проверка отката транзакции с аудитом, конкурирующий PUT даёт один успех. Ежедневная внешняя копия и пробное восстановление |
| 3. Медиа | Потоковый приём, обработка, контролируемая выдача, очистка и восстановление из копии |
| 4. Основной контент | Филиалы, галереи, специалисты, услуги и прайс подключены локально. Лояльность подключена отдельно |
| 5. Работы и отзывы | Перенос редакторов, бота, модерации и импорта |
| 6. Публикации | Акции, статьи, новости и видео |
| 7. Запуск | Итоговая проверка связей, резервной копии, восстановления и рабочего окружения |

XLSX из §7 и расширенная автоматизация эксплуатации отложены до практической необходимости.

При реализации проверять backend через npm run typecheck, npm test и npm run build, интеграционные сценарии с изолированными PostgreSQL и MinIO. Для изменённого frontend соблюдать AGENTS.md, Playwright применять адресно для Mini App, Range, геометрии редактора и навигации. Визуальная приёмка остаётся за владельцем. Здесь перечислены будущие критерии, а не результаты тестов.

## 11. Вопросы для согласования

1. Какие URL и материалы считать приоритетными при расхождении оригинала с локальными редакциями? Какие фото разрешено заменить?
2. Какие суммы перенести при нескольких вариантах через «/» в источнике? Какие дубли подтвердить по отчёту импорта?
3. Какие сроки хранения задать для оригиналов, удалённых записей, журнала и внешних резервных копий? Какие RPO, RTO и окно остановки записи допустимы?
4. Разрешать ли редакторскую коррекцию импортированного текста с сохранением оригинала? Как часто администраторам актуализировать замеры рейтингов?
5. Нужна ли отдельная публичная выдача видео? Какие лимиты видео и объём хранилища подтвердить?
