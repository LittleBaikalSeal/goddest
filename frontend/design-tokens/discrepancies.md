# Наблюдения при миграции токенов

Секция Figma `4863:46912`. Сравнение выполнено по локальным данным. В выгрузке есть примеры привязок, но нет полной карты свойств каждого экземпляра. Ниже перечислены кандидаты для проверки, а не подтверждённые дефекты вёрстки. Уверенность относится к выбору кандидата. Значения в таблице оставлены без изменения. Пути указаны от `src/`.

## Точность трекинга

Для всех строк таблицы свойство — `letter-spacing`. В Figma `Font/font-spacing/button/large` и `Font/font-spacing/button/medium` равны `0.20000000298023224px`, `Font/font-spacing/caption/regular` — `0.4000000059604645px`. В таблице используются окончания этих путей. Браузер может отображать значения одинаково. Исходные числа различаются.

| Файл и селектор или компонент | В коде | Кандидат Figma | Основание | Уверенность |
|---|---|---|---|---|
| app/layout/Header.tsx · .hero-header-booking | 0.2px | button/large | Кнопка записи, 16/20, SemiBold | высокая |
| features/home/components/Hero.tsx · .hero-license и ссылки .hero-actions | 0.2px | button/large | Ссылки действия 16/20, SemiBold | средняя |
| shared/ui/CategoryFilters.tsx · button | 0.2px | button/medium, button/large | Пары 14/18 и 16/20 на разных ширинах | высокая |
| shared/ui/SectionActions.tsx · pill и ссылка записи | 0.2px | button/medium, button/large | Кнопки двух размеров, высота строки зависит от класса | средняя |
| features/works/components/Works.tsx · .works-footer a | 0.2px | button/large | Ссылка действия 16/20 | высокая |
| features/reviews/components/Reviews.css · .reviews-all | .2px | button/large | 16/20 и вес 600 | высокая |
| features/services/components/Services.css · .services-categories button | .2px | button/large | Адаптивный размер до 16, вес 600 | средняя |
| features/services/components/ServiceCatalogueHero.css · .consultation-copy a[href="#booking"] | .2px | button/large | Кнопка записи с масштабированием | средняя |
| shared/ui/SearchField.css · .site-search | .2px | button/medium | Совпадает 14/18, но это поле ввода | низкая |
| features/works/components/BeforeAfter.css · .before-after[data-variant='grid'] .before-after__label | 0.2px | button/large | Высота строки 20 и вес 600, подпись вместо кнопки | низкая |
| features/legal/LegalPage.css · .info-rows.interior-content .info-row-copy > span | .2px | button/large | Совпадает 16/20, отличается роль и вес | низкая |
| features/contacts/ContactsPage.css · .clinic-instructions h3 | .2px | button/large | Вес 600 и верхний предел 16, другой тип элемента | низкая |
| features/contacts/ContactsPage.css · .clinic-instructions p | .4px | caption/regular | 12/16 и вес 500 | средняя |
| features/footer/components/Footer.css · .footer-bottom | .4px | caption/regular | Подпись 12/16, Medium | высокая |
| features/articles/ArticlePages.css · .publication-author small | .4px | caption/regular | Подпись автора, масштабируемый размер | средняя |
| features/reviews/components/Reviews.css · .review-author-line time | .4px | caption/regular | Дата 12/16, Medium | высокая |

## Остальные кандидаты

| Файл и селектор | Свойство | В коде | Кандидат Figma | Основание | Уверенность |
|---|---|---|---|---|---|
| features/booking/components/Booking.css · .booking-form > button:disabled | opacity | .6 | Opacity/disabled = 20% | Состояние ожидания отправки, возможен отдельный стиль | средняя |
| features/reviews/components/ReviewsPage.css · .review-pagination button:disabled | opacity | .5 | Opacity/disabled = 20% | Неактивная пагинация | средняя |
| features/footer/components/Footer.css · .site-footer и .footer-bottom при ширине от 1600px | padding-top | 41px | Gap/3xl = 40px | В базовом варианте отступ 40px, есть разделитель 1px. Возможна компенсация | низкая |
| features/contacts/ContactsPage.css · .clinic-instructions h3, базовое правило | line-height | 1.36 при 22px | Font/line-height/heder/H5 = 28px | Заголовок Gros Ventre размером 22px. Иная единица и есть переопределения | низкая |
| features/promotions/PromotionPages.css · .offer-hero-actions .interior-button-dark | gap | 20px | Gap/l = 16px | В примере кнопки записи в шапке есть Gap/l, для этой кнопки привязка неизвестна | низкая |

Радиусы карточек вакансий 40px и 64px в `features/jobs/JobsPage.css` (`.job-grid li`, `border-radius`) не представлены в шкале. Кандидат не установлен. Назначение конкретного радиуса неизвестно, уверенность низкая. Локальная геометрия и адаптивные выражения не сопоставлялись по ближайшему числу.

## Исключения по результатам рендера

- В `features/footer/components/Footer.tsx`, `features/works/components/Works.tsx` и `WorksCarousel.tsx` оставлен исходный класс цвета с модификатором /60. Вариант с Color/primary/dark менял вычисленные компоненты OKLab при смешивании Tailwind.
- В `shared/ui/InfoRows.css` у `.info-row-copy strong` и `.info-row-copy > span` сохранён исходный font с calc(). После добавления var() менялась точность вычисления line-height в production, затем высота блоков.
