# Богиня · повторная приёмка 23.12.2026

31 пункт. На ручной приёмке 21 пункт, сохранены 9 ранее принятых, подключение кабинета отложено. Состояние локальной копии goddess-dev после миграций. Публикация не выполнялась.

[Главная](http://127.0.0.1:5173/) · [Админка](http://127.0.0.1:5173/admin/) · [Статическая сборка](http://127.0.0.1:4174/goddess-demo/) · [Figma Ready](https://www.figma.com/design/zCVCJk7iBB9LgkXGqLYNEE/?node-id=4621-18155) · [Сайт клиники](https://xn--73-9kciz4ae3l.xn--p1ai/)

Снимки открываются по ссылкам под пунктами и в таблице аппаратов. В сравнениях с несколькими кадрами подписи указывают источник и состояние. Варианты без отдельного макета проверены по согласованной адаптации. Номера узлов ведут только в указанную копию Figma.

## Статьи

### A1 · Карусель и видео · На приёмке

В карусели открывается только активная карточка. Видео обрабатывает нажатие отдельно. Перетаскивание подавляет последующий клик. У закреплённого заголовка плавное подчёркивание. Проверены мышь, клавиатура, боковые карточки, свайп, стрелки и переход назад на 1920 и 390 px. С локальной подстановкой тестового WebM время проигрывания росло, адрес не менялся. В двух публикациях роликов нет, кнопка останется недоступной до загрузки. На 390 px баннер выше макета на 48 px из-за двух дополнительных строк реального заголовка.

[Карусель](http://127.0.0.1:5173/#articles) · [Статьи](http://127.0.0.1:5173/articles) · Figma [4993:45771](https://www.figma.com/design/zCVCJk7iBB9LgkXGqLYNEE/?node-id=4993-45771) · [4993:45229](https://www.figma.com/design/zCVCJk7iBB9LgkXGqLYNEE/?node-id=4993-45229) · [5002:58265](https://www.figma.com/design/zCVCJk7iBB9LgkXGqLYNEE/?node-id=5002-58265)

Снимки  [A1-1920](screens/A1-1920.webp) · [A1-390](screens/A1-390.webp) · [A1-catalog1920](screens/A1-catalog1920.webp) · [A1-play-1920](screens/A1-play-1920.webp) · [A1-play-390](screens/A1-play-390.webp) · [A1-playback-1920](screens/A1-playback-1920.webp) · [A1-playback-390](screens/A1-playback-390.webp)

### A2 · Обложки и следующая статья · На приёмке

Для первой обложки подготовлен согласованный кадр из имеющегося фото. Для второй браузер подбирает разрешение через srcset и sizes. При редакторской замене приоритет получает новая версия API. Проверены обе обложки, смена URL фото, DPR 1, 1,5 и 2. Переход к следующей статье скрыт параметром showNext, логика сохранена. Ограничение детализации первой фотографии разобрано ниже.

[Первая статья](http://127.0.0.1:5173/articles/4830c953-567c-4173-9d73-d0cf33891dac) · [Вторая статья](http://127.0.0.1:5173/articles/c180d1f8-c90a-4d0f-9bf9-80d8fdaa6bef) · Figma [5062:57969](https://www.figma.com/design/zCVCJk7iBB9LgkXGqLYNEE/?node-id=5062-57969) · [5062:58092](https://www.figma.com/design/zCVCJk7iBB9LgkXGqLYNEE/?node-id=5062-58092)

Снимки  [A2-1950](screens/A2-1950.webp) · [A2-390](screens/A2-390.webp) · [A2-acne-1950](screens/A2-acne-1950.webp)

### A3 · Прямые ссылки Pages · Принято ранее

Сохранены маршруты с префиксом /goddess-demo/. В локальной статической сборке проверены прямой вход, index.html, обновление, возврат и загрузка медиа на двух размерах экрана.

[Статья в Pages](http://127.0.0.1:4174/goddess-demo/articles/4830c953-567c-4173-9d73-d0cf33891dac/index.html) · [Сборка](http://127.0.0.1:4174/goddess-demo/) · Figma [5062:57969](https://www.figma.com/design/zCVCJk7iBB9LgkXGqLYNEE/?node-id=5062-57969) · [5062:58092](https://www.figma.com/design/zCVCJk7iBB9LgkXGqLYNEE/?node-id=5062-58092)

### A4 · Общие публикации · Принято ранее

Сохранён общий список публикаций. Проверены переходы из блоков услуг и аппаратов в детальную статью. Тематическая привязка публикаций к услугам не вводилась.

[СПА](http://127.0.0.1:5173/services/spa) · [Лазер](http://127.0.0.1:5173/equipment/neodymium) · Figma [5062:56594](https://www.figma.com/design/zCVCJk7iBB9LgkXGqLYNEE/?node-id=5062-56594)

## Главная и общие разделы

### H1 · Первый экран · На приёмке

Смягчены начало и конец размытия. «Богиня» остаётся в одной строке. На промежуточных ширинах текст и кнопки отведены от лица. Повторная сверка на 390, 960, 1024, 1280 и 1920 px без швов и горизонтального переполнения. На 960 px стрелка лицензии касается контура волос, надпись читается.

[Главная](http://127.0.0.1:5173/) · Figma [4993:45371](https://www.figma.com/design/zCVCJk7iBB9LgkXGqLYNEE/?node-id=4993-45371) · [4993:44927](https://www.figma.com/design/zCVCJk7iBB9LgkXGqLYNEE/?node-id=4993-44927)

Снимки  [H1-1920](screens/H1-1920.webp) · [H1-390](screens/H1-390.webp) · [H1-widths](screens/H1-widths.webp)

### H2 · Фотография команды · На приёмке

Фотография выведена за границу внутреннего контейнера, восстановлены правый край, лента и мягкий нижний переход. На телефоне используется единая композиция с веткой. Проверены правый край, декор и маска на 390, 960, 1024, 1280 и 1920 px. Вертикальный срез не повторился.

[О центре](http://127.0.0.1:5173/about) · Figma [5002:58651](https://www.figma.com/design/zCVCJk7iBB9LgkXGqLYNEE/?node-id=5002-58651) · [5002:65927](https://www.figma.com/design/zCVCJk7iBB9LgkXGqLYNEE/?node-id=5002-65927) · [5080:79392](https://www.figma.com/design/zCVCJk7iBB9LgkXGqLYNEE/?node-id=5080-79392)

Снимки  [H2-1920](screens/H2-1920.webp) · [H2-390](screens/H2-390.webp)

### H3 · Бегущие заголовки · На приёмке

Только у заголовков отключены паузы при наведении и reduced motion. Проверены 12 дорожек, граница 32-секундного линейного цикла и движение под курсором. Смещение за 1 мс у стыка составило примерно 0,04–0,10 px в зависимости от ширины. Остальные анимации продолжают учитывать системную настройку.

[Главная](http://127.0.0.1:5173/) · [О центре](http://127.0.0.1:5173/about) · Figma [4993:45369](https://www.figma.com/design/zCVCJk7iBB9LgkXGqLYNEE/?node-id=4993-45369)

### H4 · Контакты · Принято ранее

Оформление сохранено. При контрольном открытии на 390 и 1920 px нет ошибок страницы и горизонтальной прокрутки.

[Контакты](http://127.0.0.1:5173/contacts) · Figma [5002:58083](https://www.figma.com/design/zCVCJk7iBB9LgkXGqLYNEE/?node-id=5002-58083)

### H5 · Качество фотографий акций · На приёмке

Устранены повторная интерполяция из-за дробного сдвига и общая перспектива контейнера. В движении перспектива применяется к карточкам, в центре после остановки transform отключён. Проверены обе карусели, боковое положение, движение и остановка на пяти конфигурациях от 320 до 1950 px. Источник изображения не переключается. Замеры ниже.

[На главной](http://127.0.0.1:5173/#promotions) · [Акции](http://127.0.0.1:5173/promotions) · Figma [4993:46561](https://www.figma.com/design/zCVCJk7iBB9LgkXGqLYNEE/?node-id=4993-46561) · [5002:56483](https://www.figma.com/design/zCVCJk7iBB9LgkXGqLYNEE/?node-id=5002-56483)

Снимки  [H5-1920](screens/H5-1920.webp) · [H5-390](screens/H5-390.webp) · [H5-details](screens/H5-details.webp) · [H5-motion](screens/H5-motion.webp) · [H5-DPR15](screens/H5-DPR15.webp) · [H5-recheck](screens/H5-recheck.webp)

### H6 · Описание акции · Принято ранее

Сохранено ограничение описания двумя строками с многоточием. Проверено вместе с H5. Высота содержимого зависит от переносов реального текста.

[Акции](http://127.0.0.1:5173/promotions) · Figma [4993:46772](https://www.figma.com/design/zCVCJk7iBB9LgkXGqLYNEE/?node-id=4993-46772)

### H7 · Каталоги и оборот карт · На приёмке

Убраны разделители и подпись под картой. На обороте контурный бейдж и условие из API. Проверены все три варианта — 2% при первом посещении, 2,5% от 250 000 ₽, 3% от 350 000 ₽. Исправлен первый тап после быстрого свайпа. Переворот, кнопки и прокрутка проверены на 320, 390, 1280 и 1920 px.

[Цены](http://127.0.0.1:5173/prices) · [Услуги](http://127.0.0.1:5173/services) · [Лояльность](http://127.0.0.1:5173/loyalty) · Figma [5002:59764](https://www.figma.com/design/zCVCJk7iBB9LgkXGqLYNEE/?node-id=5002-59764) · [5005:67674](https://www.figma.com/design/zCVCJk7iBB9LgkXGqLYNEE/?node-id=5005-67674)

Снимки  [H7-catalog-1920](screens/H7-catalog-1920.webp) · [H7-catalog-390](screens/H7-catalog-390.webp) · [H7-1920](screens/H7-1920.webp) · [H7-390](screens/H7-390.webp) · [H7-back-1920](screens/H7-back-1920.webp) · [H7-back-390](screens/H7-back-390.webp)

### H8 · Вход и оформление регистрации · Принято ранее

Сохранены согласованные элементы шапки и регистрации. Главная и лояльность проверены на двух ширинах. Рабочая авторизация не подключена.

[Главная](http://127.0.0.1:5173/) · [Лояльность](http://127.0.0.1:5173/loyalty) · Figma [5062:80826](https://www.figma.com/design/zCVCJk7iBB9LgkXGqLYNEE/?node-id=5062-80826) · [5068:24539](https://www.figma.com/design/zCVCJk7iBB9LgkXGqLYNEE/?node-id=5068-24539)

### H9 · Подключение кабинета · Отложено

По решению заказчика регистрация, авторизация, начисление бонусов и выдача карты отложены. Операции с реальными аккаунтами не выполнялись.

[Лояльность](http://127.0.0.1:5173/loyalty) · Figma [5068:24539](https://www.figma.com/design/zCVCJk7iBB9LgkXGqLYNEE/?node-id=5068-24539)

## Специалисты

### S1 · Профиль и общий список · На приёмке

Убрана надпись «О специалисте». Исправлены пропорции и размещение портретов с учётом параметров фото. В списке показаны доступные данные выбранного человека — круглое превью, запуск видео, стаж, звёзды, оценка и отзывы. Проверены все 15 в списке и профилях на 320, 390, 1200 и 1920 px. Стеклянные стрелки повторно проверены на всех 15 мобильных портретах. Отдельного мобильного фрейма профиля нет.

[Специалисты](http://127.0.0.1:5173/specialists) · [Якубовская](http://127.0.0.1:5173/specialists/c8df93f1-8680-4614-ba8b-ae848d681d5e) · Figma [5061:49938](https://www.figma.com/design/zCVCJk7iBB9LgkXGqLYNEE/?node-id=5061-49938) · [5062:82034](https://www.figma.com/design/zCVCJk7iBB9LgkXGqLYNEE/?node-id=5062-82034) · [5002:55115](https://www.figma.com/design/zCVCJk7iBB9LgkXGqLYNEE/?node-id=5002-55115)

Снимки  [profile](screens/compare-profile.webp) · [list](screens/compare-list.webp) · [mobile](screens/compare-mobile.webp) · [portraits-desktop](screens/compare-portraits-desktop.webp) · [portraits-mobile](screens/compare-portraits-mobile.webp) · [catalogue-desktop](screens/compare-catalogue-desktop.webp) · [catalogue-mobile](screens/compare-catalogue-mobile.webp)

### S2 · Вид галереи · На приёмке

Сохранено оформление после перехода на данные API. Проверены миниатюры, открытие, порядок всех пяти изображений и повторный цикл в профиле и разделе «О центре».

[Якубовская](http://127.0.0.1:5173/specialists/c8df93f1-8680-4614-ba8b-ae848d681d5e) · [О центре](http://127.0.0.1:5173/about) · Figma [5062:82927](https://www.figma.com/design/zCVCJk7iBB9LgkXGqLYNEE/?node-id=5062-82927) · [5004:66394](https://www.figma.com/design/zCVCJk7iBB9LgkXGqLYNEE/?node-id=5004-66394)

Снимки  [gallery](screens/compare-gallery.webp) · [gallery-mobile](screens/compare-gallery-mobile.webp)

### S3 · Видеовизитки · На приёмке

Используется явный признак врача и наличие ролика. В dev проигрывается визитка Якубовской. В изоляции проверены смена статуса и запрет доступа по старой публичной ссылке после снятия признака.

[Специалисты](http://127.0.0.1:5173/specialists) · [Якубовская](http://127.0.0.1:5173/specialists/c8df93f1-8680-4614-ba8b-ae848d681d5e) · [Админка](http://127.0.0.1:5173/admin/) · Figma [5002:55115](https://www.figma.com/design/zCVCJk7iBB9LgkXGqLYNEE/?node-id=5002-55115) · [5062:82034](https://www.figma.com/design/zCVCJk7iBB9LgkXGqLYNEE/?node-id=5062-82034)

### S4 · Рейтинг и отзывы · На приёмке

Прямоугольная подложка убрана. При наведении подчёркивается число отзывов, геометрия не меняется. В браузере проверены прозрачность, клавиатурный фокус и открытие отзывов.

[Якубовская](http://127.0.0.1:5173/specialists/c8df93f1-8680-4614-ba8b-ae848d681d5e) · [Специалисты](http://127.0.0.1:5173/specialists) · Figma [5062:82034](https://www.figma.com/design/zCVCJk7iBB9LgkXGqLYNEE/?node-id=5062-82034) · [5002:55115](https://www.figma.com/design/zCVCJk7iBB9LgkXGqLYNEE/?node-id=5002-55115)

Снимки  [profile](screens/compare-profile.webp) · [mobile](screens/compare-mobile.webp)

### S5 · Стаж · На приёмке

Добавлены год начала практики и источник. По 13 точным совпадениям ФИО и UUID год оценён как 2026 минус опубликованный стаж. Стаж пересчитывается ежегодно со склонением «год», «года», «лет». Проверены редактирование, повторное чтение и вывод. У Зайкиной и Шейерман стаж скрыт до получения данных.

[Специалисты](http://127.0.0.1:5173/specialists) · [Якубовская](http://127.0.0.1:5173/specialists/c8df93f1-8680-4614-ba8b-ae848d681d5e) · [Админка](http://127.0.0.1:5173/admin/) · Figma [5062:82034](https://www.figma.com/design/zCVCJk7iBB9LgkXGqLYNEE/?node-id=5062-82034) · [5002:55115](https://www.figma.com/design/zCVCJk7iBB9LgkXGqLYNEE/?node-id=5002-55115)

### S6 · Должности · На приёмке

Сохранён справочник нескольких специализаций. Скорректированы назначения Куровой, Глушенковой, Хасяновой и Мударисовой. У Хасяновой оставлен косметолог-эстетист. Зайкина, Шейерман и Тегерлина сохранены по согласованию. Сабина и «кузенов» не добавлены. Проверены все публичные карточки и сохранение в изолированной админке. Сводка ниже.

[Специалисты](http://127.0.0.1:5173/specialists) · [Админка](http://127.0.0.1:5173/admin/) · Figma [5061:49938](https://www.figma.com/design/zCVCJk7iBB9LgkXGqLYNEE/?node-id=5061-49938) · [5002:55115](https://www.figma.com/design/zCVCJk7iBB9LgkXGqLYNEE/?node-id=5002-55115)

### S7 · Управление дипломами · На приёмке

Перенесены пять уникальных сканов Якубовской в MinIO с порядком исходных файлов 3, 4, 5, 1, 2. В изоляции проверены загрузка нескольких файлов, просмотр, перестановка, снятие привязки, повторное чтение и защита используемого файла. При повторном импорте дублей нет. Портреты сохранены.

[Админка](http://127.0.0.1:5173/admin/) · [Якубовская](http://127.0.0.1:5173/specialists/c8df93f1-8680-4614-ba8b-ae848d681d5e) · [О центре](http://127.0.0.1:5173/about) · Figma [5062:82927](https://www.figma.com/design/zCVCJk7iBB9LgkXGqLYNEE/?node-id=5062-82927) · [5004:66394](https://www.figma.com/design/zCVCJk7iBB9LgkXGqLYNEE/?node-id=5004-66394)

Снимки  [gallery](screens/compare-gallery.webp) · [gallery-mobile](screens/compare-gallery-mobile.webp)

## Услуги, аппараты и космецевтика

### V1 · Фотографии в каталоге · Принято ранее

Сохранены фотографии из API и резервные изображения. Проверено открытие разделов на 390 и 1920 px, отдельно пройден путь от редактора услуг до публичного каталога.

[Цены](http://127.0.0.1:5173/prices) · [Услуги](http://127.0.0.1:5173/services) · [Лояльность](http://127.0.0.1:5173/loyalty) · Figma [4993:45907](https://www.figma.com/design/zCVCJk7iBB9LgkXGqLYNEE/?node-id=4993-45907) · [5001:41988](https://www.figma.com/design/zCVCJk7iBB9LgkXGqLYNEE/?node-id=5001-41988)

Снимки  [H7-catalog-1920](screens/H7-catalog-1920.webp) · [H7-catalog-390](screens/H7-catalog-390.webp)

### V2 · Длинные названия · Принято ранее

Сохранены перенос названий и цельная сумма. На мобильной и настольной ширине при проверке прайса горизонтальной прокрутки нет.

[Цены](http://127.0.0.1:5173/prices) · [Коррекция фигуры](http://127.0.0.1:5173/services/body-contouring) · Figma [4993:45907](https://www.figma.com/design/zCVCJk7iBB9LgkXGqLYNEE/?node-id=4993-45907) · [5063:139620](https://www.figma.com/design/zCVCJk7iBB9LgkXGqLYNEE/?node-id=5063-139620)

Снимки  [price](screens/price.webp)

### V3 · Редактирование фотографий · Принято ранее

Существующие поля фотографий услуги и карточки сохранены. Изолированный браузерный сценарий catalogue-ui.mjs прошёл от мобильной админки до сайта.

[Админка](http://127.0.0.1:5173/admin/) · [Удаление волос](http://127.0.0.1:5173/services/hair-removal) · Figma [5001:41988](https://www.figma.com/design/zCVCJk7iBB9LgkXGqLYNEE/?node-id=5001-41988) · [5063:139881](https://www.figma.com/design/zCVCJk7iBB9LgkXGqLYNEE/?node-id=5063-139881)

### V4 · Страницы аппаратов · На приёмке

Исправлены ленты, края слоёв, смягчение масок, масштаб аппаратов, типографика и оптика стрелок. VELASHAPE получил собственные характеристики и описание. Второй слайд Candela переименован по уточнению заказчика, прежний URL сохранён. Все 15 проверены по кругу на 320, 390, 960 и 1920 px, перчатки ещё на 480, 768 и 1280 px. Отдельная детальная композиция в Figma есть для лазера. Для остальных использованы соответствующие слайды и согласованная адаптация. Все снимки и ссылки ниже.

[Лазер](http://127.0.0.1:5173/equipment/neodymium) · [VELASHAPE](http://127.0.0.1:5173/equipment/velashape) · [Перчатки](http://127.0.0.1:5173/equipment/candela) · [Candela](http://127.0.0.1:5173/equipment/candela-single) · Figma [5062:53236](https://www.figma.com/design/zCVCJk7iBB9LgkXGqLYNEE/?node-id=5062-53236) · [5061:50819](https://www.figma.com/design/zCVCJk7iBB9LgkXGqLYNEE/?node-id=5061-50819) · [5061:50939](https://www.figma.com/design/zCVCJk7iBB9LgkXGqLYNEE/?node-id=5061-50939) · [5004:66182](https://www.figma.com/design/zCVCJk7iBB9LgkXGqLYNEE/?node-id=5004-66182)

Снимки  [neodymium](screens/neodymium.webp) · [neodymium-mobile](screens/neodymium-mobile.webp) · [velashape](screens/velashape.webp) · [velashape-mobile](screens/velashape-mobile.webp) · [candela](screens/candela.webp) · [candela-mobile](screens/candela-mobile.webp)

### V5 · Эффекты и связи · На приёмке

В каталоге 15 аппаратов, 10 заполненных наборов характеристик и эффектов, 14 связей с услугами. Проверены редактирование, повторное чтение, привязка нескольких услуг и вывод на сайте. Для Клион Дот, перчаток, Iplaser, Revixan и XINGCET поля оставлены пустыми по согласованию. Источники сведены ниже.

[Админка](http://127.0.0.1:5173/admin/) · [VELASHAPE](http://127.0.0.1:5173/equipment/velashape) · [Коррекция фигуры](http://127.0.0.1:5173/services/body-contouring) · Figma [5062:53236](https://www.figma.com/design/zCVCJk7iBB9LgkXGqLYNEE/?node-id=5062-53236) · [5061:50819](https://www.figma.com/design/zCVCJk7iBB9LgkXGqLYNEE/?node-id=5061-50819)

### V6 · Арома-дуга · На приёмке

Сохранена кушетка. Исправлены края лент, размытие и положение изображения. Проверены детальная страница и переключение на слайд в «О центре» при ширинах от 320 до 1920 px, включая край ленты при 768 px.

[Арома-дуга](http://127.0.0.1:5173/equipment/aroma) · [О центре](http://127.0.0.1:5173/about) · Figma [5061:50849](https://www.figma.com/design/zCVCJk7iBB9LgkXGqLYNEE/?node-id=5061-50849) · [5004:66182](https://www.figma.com/design/zCVCJk7iBB9LgkXGqLYNEE/?node-id=5004-66182)

Снимки  [aroma](screens/aroma.webp) · [aroma-mobile](screens/aroma-mobile.webp) · [about-aroma](screens/about-aroma.webp) · [about-mobile](screens/about-mobile.webp)

### V7 · Движение витрины · На приёмке

Фотографии больше не открывают окно увеличения. За 720 мс передний товар уходит, дальний увеличивается, следующий входит сбоку. Перемещение и глубина задаются transform и opacity с замедлением. Проверены кадры в начале, середине и конце, обратное движение, быстрые свайпы, переход через край, вертикальная прокрутка, варианты с 0, 1, 2, 4 и 5 товарами.

[О центре](http://127.0.0.1:5173/about) · Figma [5002:59488](https://www.figma.com/design/zCVCJk7iBB9LgkXGqLYNEE/?node-id=5002-59488) · [5004:66473](https://www.figma.com/design/zCVCJk7iBB9LgkXGqLYNEE/?node-id=5004-66473) · [5004:66492](https://www.figma.com/design/zCVCJk7iBB9LgkXGqLYNEE/?node-id=5004-66492)

Снимки  [V7-1920](screens/V7-1920.webp) · [V7-390](screens/V7-390.webp) · [V7-motion-320](screens/V7-motion-320.webp) · [V7-motion-390](screens/V7-motion-390.webp)

### V8 · Редактор товаров · На приёмке

В админке «Космецевтика» доступны название, фото, цена, ссылка, порядок и видимость. Через API перенесены четыре позиции прежней витрины с фотографиями. Цены и адреса магазинов оставлены пустыми. В изоляции проверены создание, изменение, публикация, скрытие, повторное чтение, ссылки и порядок в публичной витрине.

[Админка](http://127.0.0.1:5173/admin/) · [О центре](http://127.0.0.1:5173/about) · Figma [5002:59488](https://www.figma.com/design/zCVCJk7iBB9LgkXGqLYNEE/?node-id=5002-59488) · [5004:66473](https://www.figma.com/design/zCVCJk7iBB9LgkXGqLYNEE/?node-id=5004-66473)

Снимки  [V7-1920](screens/V7-1920.webp) · [V7-390](screens/V7-390.webp)

### V9 · Коррекция фигуры · На приёмке

Добавлены управляемые зона воздействия, продолжительность, виды процедур, метод и подбор программы. В «Вся информация об услуге» раскрывается описание клиники. На ширине 1920 px блок справа имеет размер 752 × 184 при x=1080, y=490, блок информации — 1856 × 156. Проверены раскрытие и сохранение через редактор. Сохранена принятая пагинация прайса. Рейтинг и видео без источника не показаны.

[Коррекция фигуры](http://127.0.0.1:5173/services/body-contouring) · [Админка](http://127.0.0.1:5173/admin/) · [Источник](https://xn--73-9kciz4ae3l.xn--p1ai/uslugi/korrekciya-figury/) · Figma [5063:139570](https://www.figma.com/design/zCVCJk7iBB9LgkXGqLYNEE/?node-id=5063-139570) · [5063:139620](https://www.figma.com/design/zCVCJk7iBB9LgkXGqLYNEE/?node-id=5063-139620)

Снимки  [body-contouring](screens/body-contouring.webp) · [price](screens/price.webp)

### V10 · Удаление волос · На приёмке

Изменён только мобильный кадр. На 320, 390, 480 и 768 px видны зона воздействия, насадка и ход процедуры. Настольный контрольный снимок совпал с прежним. Отдельного мобильного макета нет.

[Удаление волос](http://127.0.0.1:5173/services/hair-removal) · Figma [5063:139881](https://www.figma.com/design/zCVCJk7iBB9LgkXGqLYNEE/?node-id=5063-139881)

Снимки  [hair-removal](screens/hair-removal.webp)

### V11 · СПА до и после · Принято ранее

Сохранён принятый вариант. Открытие страницы и блок статей проверены на двух ширинах. Фотографии не искались и не переносились.

[СПА](http://127.0.0.1:5173/services/spa) · Figma [5063:140355](https://www.figma.com/design/zCVCJk7iBB9LgkXGqLYNEE/?node-id=5063-140355)

## Проверка данных по каждому специалисту

Источник стажа и уточнённых должностей — [специалисты клиники](https://xn--73-9kciz4ae3l.xn--p1ai/spetsialisty/). Снимок от 23.12.2026 сопоставлен с прежней таблицей по ФИО и идентификаторам. Годы начала практики приблизительные. Знак «—» в столбце врача означает отсутствие включённого признака для показа ролика. Это не заключение о квалификации. Отзывы с сайта не импортировались.

| Профиль | Должности в API | Начало практики | Признак врача | Дипломы |
| --- | --- | --- | --- | --- |
| [Якубовская Марьям Маратовна](http://127.0.0.1:5173/specialists/c8df93f1-8680-4614-ba8b-ae848d681d5e) | Дерматолог, Врач-косметолог, Терапевт | ≈ 2008 | Да | 5 |
| [Тегерлина Виктория Витальевна](http://127.0.0.1:5173/specialists/563685b3-996d-4db5-be9d-a831f369fe14) | Дерматолог, Косметолог, Педиатр | ≈ 2017 | — | 0 |
| [Красноярская Юлия Сергеевна](http://127.0.0.1:5173/specialists/32487652-ab61-4a0d-b07e-46478c27a970) | Дерматолог, Врач-косметолог | ≈ 2021 | Да | 0 |
| [Курова Оксана Валерьевна](http://127.0.0.1:5173/specialists/76473d9f-d2f8-4c5b-8cf0-353461b3f0ec) | Врач-косметолог, Дерматолог | ≈ 2008 | Да | 0 |
| [Благовская Юлия Викторовна](http://127.0.0.1:5173/specialists/9cf0fdf7-a093-4e6d-94be-4f4926df0baa) | Дерматолог, Врач-косметолог | ≈ 2017 | Да | 0 |
| [Мухаметжанова Гузель Галимзановна](http://127.0.0.1:5173/specialists/1b320c72-f667-4c40-a045-fc2452b8fa01) | Медицинская сестра | ≈ 2006 | — | 0 |
| [Бизяева Диана Валерьевна](http://127.0.0.1:5173/specialists/d1230ebc-217b-4e43-824f-b404467c4ed6) | Дерматолог, Врач-косметолог, Педиатр | ≈ 2022 | Да | 0 |
| [Позднякова Асия Ринатовна](http://127.0.0.1:5173/specialists/8dc0fe00-1f0f-482c-89b7-7d82f3204ada) | Косметолог-эстетист | ≈ 2011 | — | 0 |
| [Бруква Светлана Александровна](http://127.0.0.1:5173/specialists/74848756-5b30-4f9d-8881-28299a2510de) | Косметолог-эстетист | ≈ 2019 | — | 0 |
| [Бугор Нина Васильевна](http://127.0.0.1:5173/specialists/b543e5dc-5da5-4ebd-a9fb-db95684cd7bd) | Косметолог, Медицинская сестра | ≈ 1990 | — | 0 |
| [Глушенкова Юлия Вячеславовна](http://127.0.0.1:5173/specialists/6b83c32f-5c26-403a-b7b1-756a8b2d5715) | Медицинская сестра | ≈ 2022 | — | 0 |
| [Хасянова Алсу Ильдусовна](http://127.0.0.1:5173/specialists/919c4e2a-5799-4ac4-866b-8dd3765dad43) | Косметолог-эстетист | ≈ 2002 | — | 0 |
| [Мударисова Алсу Хабибуллаевна](http://127.0.0.1:5173/specialists/505bb1bb-b96e-42ce-83c3-f504338fbf7c) | Косметолог-эстетист, Медицинская сестра | ≈ 2018 | — | 0 |
| [Зайкина Наталья Викторовна](http://127.0.0.1:5173/specialists/6620d969-e47d-4592-994c-0ff0c2b92e7f) | Медицинская сестра | Нет данных | — | 0 |
| [Шейерман Майя Владимировна](http://127.0.0.1:5173/specialists/0dee2bb3-9433-4c7e-a7af-fb05ad66cb97) | Косметолог-эстетист | Нет данных | — | 0 |

## Аппараты и первоисточники

Узлы Figma показывают аппарат или соответствующий слайд. Мобильные снимки демонстрируют адаптацию. Сведения о перчатках ограничены названием заказчика. Пустые блоки на сайте не выводятся.

| Карточка | Figma | Источник эффекта | Характеристики | Услуги | Снимки |
| --- | --- | --- | --- | --- | --- |
| [Неодимовый лазер](http://127.0.0.1:5173/equipment/neodymium) | [5062-53236](https://www.figma.com/design/zCVCJk7iBB9LgkXGqLYNEE/?node-id=5062-53236) | Figma | Омоложение, Премиальность, Новинка | — | [neodymium](screens/neodymium.webp) · [neodymium-mobile](screens/neodymium-mobile.webp) |
| [VELASHAPE](http://127.0.0.1:5173/equipment/velashape) | [5061-50819](https://www.figma.com/design/zCVCJk7iBB9LgkXGqLYNEE/?node-id=5061-50819) | [Клиника](https://xn--73-9kciz4ae3l.xn--p1ai/uslugi/apparatnaya-kosmetologiya/vela-shape/) | Вакуум, Радиоволны, ИК-излучение | [Аппаратная косметология](http://127.0.0.1:5173/services/hardware), [Коррекция фигуры](http://127.0.0.1:5173/services/body-contouring) | [velashape](screens/velashape.webp) · [velashape-mobile](screens/velashape-mobile.webp) |
| [Арома-дуга](http://127.0.0.1:5173/equipment/aroma) | [5061-50849](https://www.figma.com/design/zCVCJk7iBB9LgkXGqLYNEE/?node-id=5061-50849) | [Клиника](https://xn--73-9kciz4ae3l.xn--p1ai/uslugi/massazh/spa/spa-programma-dlya-volos-s-aroma-dugoj/) | СПА, Аквамедитация, Уход за головой | [СПА-ПРОГРАММЫ в клинике «Богиня»](http://127.0.0.1:5173/services/spa) | [aroma](screens/aroma.webp) · [aroma-mobile](screens/aroma-mobile.webp) |
| [Клион Дот лазерная биоревитализация](http://127.0.0.1:5173/equipment/clion) | [5061-50879](https://www.figma.com/design/zCVCJk7iBB9LgkXGqLYNEE/?node-id=5061-50879) | Не заполнено | — | — | [clion](screens/clion.webp) · [clion-mobile](screens/clion-mobile.webp) |
| [Александритовый лазер Candela](http://127.0.0.1:5173/equipment/candela-single) | [5061-50909](https://www.figma.com/design/zCVCJk7iBB9LgkXGqLYNEE/?node-id=5061-50909) | [Клиника](https://xn--73-9kciz4ae3l.xn--p1ai/uslugi/lazernaya-epilyatsiya/aleksandritovyj-lazer/) | Лазерная эпиляция | [Удаление волос](http://127.0.0.1:5173/services/hair-removal) | [candela-single](screens/candela-single.webp) · [candela-single-mobile](screens/candela-single-mobile.webp) |
| [Токопроводящие перчатки для микротоковой терапии](http://127.0.0.1:5173/equipment/candela) | [5061-50939](https://www.figma.com/design/zCVCJk7iBB9LgkXGqLYNEE/?node-id=5061-50939) | Не заполнено | — | — | [candela](screens/candela.webp) · [candela-mobile](screens/candela-mobile.webp) |
| [Cortexil PRP](http://127.0.0.1:5173/equipment/cortexil) | [5061-50970](https://www.figma.com/design/zCVCJk7iBB9LgkXGqLYNEE/?node-id=5061-50970) | [Клиника](https://xn--73-9kciz4ae3l.xn--p1ai/uslugi/inekczionnaya-kosmetologiya/plazmoterapiya/) | Плазмотерапия, PRP | [Лечение акне](http://127.0.0.1:5173/services/acne), [Инъекционная косметология](http://127.0.0.1:5173/services/injections) | [cortexil](screens/cortexil.webp) · [cortexil-mobile](screens/cortexil-mobile.webp) |
| [Iplaser фотолечение](http://127.0.0.1:5173/equipment/iplaser) | [5061-51000](https://www.figma.com/design/zCVCJk7iBB9LgkXGqLYNEE/?node-id=5061-51000) | Не заполнено | — | — | [iplaser](screens/iplaser.webp) · [iplaser-mobile](screens/iplaser-mobile.webp) |
| [RSL](http://127.0.0.1:5173/equipment/rsl) | [5061-51030](https://www.figma.com/design/zCVCJk7iBB9LgkXGqLYNEE/?node-id=5061-51030) | [Клиника](https://xn--73-9kciz4ae3l.xn--p1ai/uslugi/apparatnaya-kosmetologiya/apparatnyj-massazh-beautylizer/) | Виброкомпрессия, Массаж, LED | [Аппаратная косметология](http://127.0.0.1:5173/services/hardware), [Коррекция фигуры](http://127.0.0.1:5173/services/body-contouring) | [rsl](screens/rsl.webp) · [rsl-mobile](screens/rsl-mobile.webp) |
| [Revixan Duo Light](http://127.0.0.1:5173/equipment/revixan) | [5061-51202](https://www.figma.com/design/zCVCJk7iBB9LgkXGqLYNEE/?node-id=5061-51202) | Не заполнено | — | — | [revixan](screens/revixan.webp) · [revixan-mobile](screens/revixan-mobile.webp) |
| [СПА капсула](http://127.0.0.1:5173/equipment/spa) | [5061-51060](https://www.figma.com/design/zCVCJk7iBB9LgkXGqLYNEE/?node-id=5061-51060) | [Клиника](https://xn--73-9kciz4ae3l.xn--p1ai/uslugi/apparatnaya-kosmetologiya/spa-kapsula/) | СПА, 30 минут | [СПА-ПРОГРАММЫ в клинике «Богиня»](http://127.0.0.1:5173/services/spa), [Аппаратная косметология](http://127.0.0.1:5173/services/hardware) | [spa](screens/spa.webp) · [spa-mobile](screens/spa-mobile.webp) |
| [KN SPECTRUM](http://127.0.0.1:5173/equipment/spectrum) | [5061-51090](https://www.figma.com/design/zCVCJk7iBB9LgkXGqLYNEE/?node-id=5061-51090) | [Клиника](https://xn--73-9kciz4ae3l.xn--p1ai/uslugi/apparatnaya-kosmetologiya/fotoomolozhenie-i-fotolechenie-lumecca/) | BPL, Импульсный свет | [Аппаратная косметология](http://127.0.0.1:5173/services/hardware) | [spectrum](screens/spectrum.webp) · [spectrum-mobile](screens/spectrum-mobile.webp) |
| [InMode / Lumecca](http://127.0.0.1:5173/equipment/inmode) | [5061-51146](https://www.figma.com/design/zCVCJk7iBB9LgkXGqLYNEE/?node-id=5061-51146) | [Клиника](https://xn--73-9kciz4ae3l.xn--p1ai/uslugi/apparatnaya-kosmetologiya/fotoomolozhenie-i-fotolechenie-lumecca/) | IPL, Фотоомоложение | [Лечение акне](http://127.0.0.1:5173/services/acne), [Аппаратная косметология](http://127.0.0.1:5173/services/hardware) | [inmode](screens/inmode.webp) · [inmode-mobile](screens/inmode-mobile.webp) |
| [Анализатор кожи лица XINGCET](http://127.0.0.1:5173/equipment/xingcet) | [5061-51174](https://www.figma.com/design/zCVCJk7iBB9LgkXGqLYNEE/?node-id=5061-51174) | Не заполнено | — | — | [xingcet](screens/xingcet.webp) · [xingcet-mobile](screens/xingcet-mobile.webp) |
| [Pacer one](http://127.0.0.1:5173/equipment/pacer) | [5061-51118](https://www.figma.com/design/zCVCJk7iBB9LgkXGqLYNEE/?node-id=5061-51118) | [Клиника](https://xn--73-9kciz4ae3l.xn--p1ai/uslugi/lazernaya-epilyatsiya/diodnaya/) | Диодный лазер, Эпиляция | [Удаление волос](http://127.0.0.1:5173/services/hair-removal) | [pacer](screens/pacer.webp) · [pacer-mobile](screens/pacer-mobile.webp) |

Дополнительно сверены [лечение акне](https://xn--73-9kciz4ae3l.xn--p1ai/uslugi/lechenie-akne/) и [коррекция фигуры](https://xn--73-9kciz4ae3l.xn--p1ai/uslugi/korrekciya-figury/).

## Схема, импорт и административная панель

Миграции PostgreSQL проверены на чистой базе и копии предыдущего состояния с данными до применения в goddess-dev. Изолированный проект goddess-accept-23 использовал отдельные БД и MinIO. В dev число миграций выросло с 13 до 17. Сверка после обновления сохранила все 71 прежних идентификатора и ключа медиа и 15 привязок портретов. Добавлено 9 изображений.

1797465613000-specialists добавляет practice_start_year, practice_source, is_doctor и таблицу specialist_diplomas с уникальными позициями и связями с media_assets. В «Специалистах» редактируются стаж, несколько должностей, статус врача и упорядоченная галерея.

1797465614000-equipment добавляет equipment, таблицу связей многие ко многим equipment_services и services.characteristics в JSONB. «Аппараты» управляют эффектами, характеристиками и связями с каталогом. «Услуги» управляют парами названий и значений и описанием.

1797465615000-products добавляет products с изображением, суммой в копейках, внешней ссылкой, порядком, публикацией и ревизией. «Космецевтика» управляет витриной. У товаров и дипломов действуют проверки медиа и защита используемых файлов.

1797465616000-gloves исправляет название только по совпадению маршрута и старого заголовка. Изменение зафиксировано в аудите.

Импорт из прежних ресурсов «О центре» через backend/scripts/import-showcase.mjs использует существующую загрузку в MinIO, блокировку и отметку в журнале. Повторный запуск проверен. Актуализированы import-specialists.mjs и import-services.mjs. Товары по порядку — «Крем-флюид для лица», «Очищающее эпигенетическое молочко для лица», «Пенка-мусс для умывания с пребиотиками», «Эпигенетический тоник с пребиотиками и микроэлементами». Демоцену 50 000 ₽ не переносили.

## Качество фотографий и прогрессивное размытие

A2. Первый JPEG в MinIO размером 960 × 1280 совпал по контрольной сумме с ресурсом макета. Вариант API image/1.webp имеет те же размеры при качестве 90. CSS увеличивал фотографию до 2174 × 2898 в рамке 1870 × 800. У самой картинки не было фильтра или трансформации. Новый настольный кадр подготовлен Lanczos3 из этого же фото, WebP 90 весит 85 670 байт. Локальный контраст на участке 250 × 170 по среднему модулю лапласиана вырос с 2,24 до 3,50 при 3,67 в Figma. Реальное разрешение исходника остаётся пределом.

| Окно / DPR | Первая обложка, файл | Вторая обложка, файл |
| --- | --- | --- |
| 1950 / 1 | 1870 × 800 | API 1920 × 1072 |
| 1950 / 2 | 1870 × 800 | 2400 × 1340 |
| 1440 / 1,5 | 1870 × 800 в рамке 1380 × 591 | 2400 × 1340 |
| 390 / 2 | API 960 × 1280 в рамке 342 × 480 | API 1920 × 1072 |

Для второго фото оригинал PNG имеет размер 2400 × 1340. Браузер нормирует naturalWidth при srcset. На 390 px он показал 860 для файла шириной 1920, на 1440 px — 1382 для файла шириной 2400. Поэтому сверялись также currentSrc, размеры загруженного файла, CSS и DPR. Безусловной выдачи оригиналов нет.

H5. У фото акций варианты WebP качества 82 имеют размеры 1024 × 939 и 1024 × 756. При 1920 px щётка занимает 201 × 437 сбоку и 251 × 522 в центре до поворота. Повторный замер после устранения общей перспективы при 1440 px и DPR 1,5 дал рост локального контраста с 12,59 до 21,62 в каталоге и с 17,17 до 21,72 на главной. На каждом переходе записано от 11 до 52 кадров. URL и разрешение стабильны. В A2 проблема связана с исходником, в H5 с компоновкой и повторным сглаживанием.

Для размытия сопоставлены типы эффектов и границы Figma с вычисленными фильтрами, клиппингом, прозрачностью, масками и снимками на контрастном фоне. CSS воспроизводит прогрессивный переход приближённо. Радиус Figma и радиус отдельного CSS-слоя не эквивалентны.

| Блок и слой Figma | Эффект Figma | Реализация и проверка |
| --- | --- | --- |
| A1, A2 · [4993:45777](https://www.figma.com/design/zCVCJk7iBB9LgkXGqLYNEE/?node-id=4993-45777) · [4993:45239](https://www.figma.com/design/zCVCJk7iBB9LgkXGqLYNEE/?node-id=4993-45239) · [5062:57972](https://www.figma.com/design/zCVCJk7iBB9LgkXGqLYNEE/?node-id=5062-57972) · [5062:58095](https://www.figma.com/design/zCVCJk7iBB9LgkXGqLYNEE/?node-id=5062-58095) | Фоновый 40 → 0 | Восемь перекрывающихся масок backdrop-filter 2,5–9,68 px. На баннере области 198 и 91 px. |
| H1 · [4993:45379](https://www.figma.com/design/zCVCJk7iBB9LgkXGqLYNEE/?node-id=4993-45379) · [4993:45380](https://www.figma.com/design/zCVCJk7iBB9LgkXGqLYNEE/?node-id=4993-45380) · [4993:44937](https://www.figma.com/design/zCVCJk7iBB9LgkXGqLYNEE/?node-id=4993-44937) | Фоновый 40 → 0 | Отражённые переходы 120 и 453 px, на мобильном 224 px с первыми 28 px без размытия. Проверены перекрывающиеся слои поверх фото. |
| H2 · [5002:58668](https://www.figma.com/design/zCVCJk7iBB9LgkXGqLYNEE/?node-id=5002-58668) · [5002:58669](https://www.figma.com/design/zCVCJk7iBB9LgkXGqLYNEE/?node-id=5002-58669) · [5002:58670](https://www.figma.com/design/zCVCJk7iBB9LgkXGqLYNEE/?node-id=5002-58670) · [5002:65936](https://www.figma.com/design/zCVCJk7iBB9LgkXGqLYNEE/?node-id=5002-65936) | Фоновый 40 → 0, слои 100 и 500 | Маски 94 и 89 px. На телефоне первые 11,125 px без размытия. У декоративных слоёв CSS 50 и 250 px, прозрачность второго 0,43. |
| H5 · [4993:46638](https://www.figma.com/design/zCVCJk7iBB9LgkXGqLYNEE/?node-id=4993-46638) · [4993:46583](https://www.figma.com/design/zCVCJk7iBB9LgkXGqLYNEE/?node-id=4993-46583) | Фоновый 21,1 → 0 | Маска копии фото с filter blur 10,55 при масштабе макета. В движении учтена высота карточки. |
| V4 · [5062:53249](https://www.figma.com/design/zCVCJk7iBB9LgkXGqLYNEE/?node-id=5062-53249) · [5062:56558](https://www.figma.com/design/zCVCJk7iBB9LgkXGqLYNEE/?node-id=5062-56558) · [5062:56559](https://www.figma.com/design/zCVCJk7iBB9LgkXGqLYNEE/?node-id=5062-56559) · [5062:56565](https://www.figma.com/design/zCVCJk7iBB9LgkXGqLYNEE/?node-id=5062-56565) · [5061:50829](https://www.figma.com/design/zCVCJk7iBB9LgkXGqLYNEE/?node-id=5061-50829) · [5061:50832](https://www.figma.com/design/zCVCJk7iBB9LgkXGqLYNEE/?node-id=5061-50832) | Слой 100 → 0 и 0 → 100, фон 100 → 0, у VELASHAPE 40 и 100 → 0 | Размытия лент в экспортированных слоях, смягчение краёв масками. Для стекла 5062:56582 радиус 4, WebGL использует видимую сцену. |
| V7 · [5004:66501](https://www.figma.com/design/zCVCJk7iBB9LgkXGqLYNEE/?node-id=5004-66501) | Фоновый 21,1 → 0 | Мобильный фон, восемь масок backdrop-filter с параметром --blur-max 10,55 px. Сверены начальный и промежуточный кадры. |

## Независимая проверка и результаты команд

Архитектурное ревью architecture_reviewer и визуальные проверки visual_qa_reviewer проводились отдельно от разработки. После замечаний повторно проверены H1–H2 на промежуточных ширинах, H5 при дробной плотности экрана, H7 после свайпа, стеклянные стрелки S1 и сохранение в админке. Открытых замечаний по изменённому поведению после повторных проверок нет.

S1. [5007:47573](https://www.figma.com/design/zCVCJk7iBB9LgkXGqLYNEE/?node-id=5007-47573) · [5007:47577](https://www.figma.com/design/zCVCJk7iBB9LgkXGqLYNEE/?node-id=5007-47577) — две области GLASS радиусом 4, кнопки 56 × 56, преломление 0,8. WebGL учитывает затухание портрета. Проверены 15 переходов при 320 и 390 px, изменение фона и возврат, в Pages при DPR 2 холсты 112 × 112. На первой карточке расхождение в контрольных точках не более двух единиц RGB.

Frontend — npm run build, npm run lint с проверкой циклов, npm run tokens:check и git diff --check прошли. В каталоге frontend успешно выполнены node scripts/check-article-carousel.mjs, check-article-interactions.mjs, check-showcase.mjs, check-service-unfold.mjs, check-review-ribbon.mjs, DESKTOP_ONLY=1 node scripts/check-glass.mjs и node scripts/check-glass-optics.mjs. Токены и визуальные эталоны не обновлялись.

Backend — npm run typecheck, npm run build и npm test прошли, 19 из 19 модульных тестов. Интеграционные тесты node --test --test-concurrency=1 прошли в двух группах, 30 основных и 7 медиа. Проверены ошибки ввода, доступ, конфликты ревизий, защита занятых файлов, восстановление обработки и повторные операции. Проверка integration/upgrade.mjs прошла, включая повтор миграции и отказ при ошибочной контрольной сумме.

В изоляции npm run test:ui прошёл с реальной загрузкой тестового фото и видео, перестановкой, предпросмотром, публикацией, скрытием и изменением. Пройдены четыре браузерных сценария node --test для integration/equipment-ui.mjs, products-ui.mjs, specialists-ui.mjs и catalogue-ui.mjs. Проверены повторное чтение и видимость на публичной странице. Реальные заявки не отправлялись.

Статика — bash tools/pages/build прошёл. В сборке 82 страницы, 91 медиафайл и всего 334 файла. Проверены маршруты, загрузка управляемых изображений, дипломы, товары, переходы аппаратов, связи с услугами и статьи под /goddess-demo/ в Chromium на настольном и мобильном размерах. SHA256 be8db06fab54829d41a1e39e78d19e01675b21ab978cd8489a877e276c03301c.

## Ограничения и наблюдения за пределами пакета

Открытых вопросов, блокирующих приёмку, нет. Позже через админку можно добавить ролики статей, цены и ссылки четырёх товаров, характеристики и эффекты пяти аппаратов, уточнённые годы и должности. Подключение кабинета остаётся отдельной задачей. Для увеличения исходной детализации первой обложки понадобится фотография большего разрешения.

Браузерные проверки выполнены в Chromium, включая эмуляцию касаний и разных DPR. На физическом iPhone, в Safari и внутри реального Telegram проверка не проводилась. Сравнения показывают фактическую композицию с текущим содержимым. Для мобильного профиля, детальной страницы аппарата и мобильного кадра V10 применена согласованная адаптация без отдельного эталона.

Наблюдение вне A1 — под текстом центральной карточки на десктопе остаётся градиент. В [4993:45799](https://www.figma.com/design/zCVCJk7iBB9LgkXGqLYNEE/?node-id=4993-45799) также предусмотрено прогрессивное размытие 40 → 0. Принятое оформление этой части не меняли.

При дополнительном алфавитном запуске всех интеграционных файлов вместе один тест отзывов получил 422 вместо 201. В media.test.mjs оставляется видео drill.mp4 для восстановления, а reviews.test.mjs обрабатывает один элемент общей очереди. При разделении групп все 37 тестов прошли. Зависимость от порядка в произвольном общем запуске осталась. Штатный набор Compose задан отдельным списком.
