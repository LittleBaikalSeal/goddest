import { lazy, useCallback, useEffect, useRef, useState } from 'react'
import { telegram } from './telegram'
import { useAdminSession } from './useAdminSession'
import { ContactsAdmin } from './contacts/ContactsAdmin'
import { ChunkBoundary } from '../../shared/ui/ChunkBoundary'
import { AdminDialog } from './AdminDialog'
import { ConfirmationContext, type Confirmation } from './useConfirmation'
import './admin.css'

const ArticlesAdmin = lazy(() => import('./ArticlesAdmin'))
const PromotionsAdmin = lazy(() => import('./PromotionsAdmin'))
const LoyaltyAdmin = lazy(() => import('./LoyaltyAdmin'))
const ProductsAdmin = lazy(() => import('./ProductsAdmin'))
const EquipmentAdmin = lazy(() => import('./EquipmentAdmin'))
const PricesAdmin = lazy(() => import('./prices/PricesAdmin'))
const ServicesAdmin = lazy(() => import('./ServicesAdmin'))
const SpecialistsAdmin = lazy(() => import('./specialists/SpecialistsAdmin'))
const WorksAdmin = lazy(() => import('./works/WorksAdmin').then(module => ({ default: module.WorksAdmin })))
const ReviewsAdmin = lazy(() => import('./reviews/ReviewsAdmin').then(module => ({ default: module.ReviewsAdmin })))

const sections = [
  { id: 'reviews', title: 'Отзывы', detail: 'Публикации пациентов и медиа' },
  { id: 'works', title: 'Работы', detail: 'Фотографии до и после' },
  { id: 'specialists', title: 'Специалисты', detail: 'Карточки команды' },
  { id: 'services', title: 'Услуги', detail: 'Страницы, витрины и подборки прайса' },
  { id: 'prices', title: 'Прайс', detail: 'Категории, позиции и варианты цен' },
  { id: 'products', title: 'Космецевтика', detail: 'Товары, фотографии и ссылки' },
  { id: 'equipment', title: 'Аппараты', detail: 'Характеристики, эффекты и услуги' },
  { id: 'articles', title: 'Статьи и новости', detail: 'Публикации, авторы и видео' },
  { id: 'promotions', title: 'Акции', detail: 'Предложения, цены и сроки действия' },
  { id: 'loyalty', title: 'Программа лояльности', detail: 'Карты, условия и услуги за баллы' },
  { id: 'contacts', title: 'Контакты', detail: 'Филиалы, график и фотографии' },
] as const

type Section = (typeof sections)[number]

export function AdminApp() {
  const { access, retry } = useAdminSession()
  const [theme, setTheme] = useState(telegram?.colorScheme)
  const [section, setSection] = useState<Section>()
  const [confirmation, confirm] = useState<Confirmation>()
  const lastSection = useRef<Section>(null)
  const sectionBack = useRef<(() => void) | null>(null)
  const goHome = useCallback(() => setSection(undefined), [])
  const registerBack = useCallback((action: () => void) => {
    sectionBack.current = action
    return () => { sectionBack.current = null }
  }, [])
  const authorized = access.status === 'authorized'

  useEffect(() => {
    if (!telegram) return
    const app = telegram
    const updateTheme = () => setTheme(app.colorScheme)
    app.onEvent('themeChanged', updateTheme)
    app.ready()
    app.expand()
    return () => app.offEvent('themeChanged', updateTheme)
  }, [])

  useEffect(() => {
    if (!authorized || !section) return
    const back = telegram?.BackButton
    const closeSection = () => {
      const dialog = Array.from(document.querySelectorAll<HTMLDialogElement>('.admin-dialog[open]')).at(-1)
      if (dialog) dialog.dispatchEvent(new Event('cancel', { cancelable: true }))
      else (sectionBack.current ?? goHome)()
    }
    back?.onClick(closeSection)
    back?.show()
    return () => {
      back?.offClick(closeSection)
      back?.hide()
    }
  }, [authorized, goHome, section])

  useEffect(() => {
    if (!authorized) return
    if (!section && lastSection.current) document.getElementById(lastSection.current.id)?.focus()
  }, [authorized, section])

  return (
    <main className="admin min-h-dvh" data-theme={theme}>
      <div className="mx-auto w-full max-w-[43rem]">
        <header className="admin-brand rounded-[2rem] px-6 py-7 sm:px-8 sm:py-9">
          <p className="admin-wordmark text-[clamp(3rem,12vw,4.75rem)] leading-none">Богиня</p>
        </header>

        <div className="mt-7 sm:mt-9">
          {access.status === 'loading' && (
            <section className="admin-card rounded-3xl p-5" role="status">
              <h1 className="text-xl font-medium">Панель управления</h1>
              <p className="admin-muted mt-2 text-sm">Проверяем доступ…</p>
            </section>
          )}

          {access.status === 'error' && (
            <section className="admin-card rounded-3xl p-5" role="alert">
              <h1 className="text-xl font-medium">{access.title}</h1>
              <p className="admin-muted mt-2 text-sm leading-relaxed">{access.message}</p>
              {access.retry && (
                <button className="work-button admin-action mt-5" onClick={retry}>
                  Повторить
                </button>
              )}
            </section>
          )}

          {authorized && (
            <ConfirmationContext value={confirm}>
              {access.session.mode === 'development' && (
                <p className="admin-muted mb-3 text-xs">Локальный режим</p>
              )}
              {section && section.id !== 'contacts' ? (
                <ChunkBoundary key={section.id} className="admin-card admin-panel">
                  {section.id === 'articles' ? <ArticlesAdmin goHome={goHome} registerBack={registerBack} />
                    : section.id === 'promotions' ? <PromotionsAdmin goHome={goHome} registerBack={registerBack} />
                    : section.id === 'loyalty' ? <LoyaltyAdmin goHome={goHome} registerBack={registerBack} />
                    : section.id === 'products' ? <ProductsAdmin goHome={goHome} registerBack={registerBack} />
                    : section.id === 'equipment' ? <EquipmentAdmin goHome={goHome} registerBack={registerBack} />
                    : section.id === 'prices' ? <PricesAdmin goHome={goHome} registerBack={registerBack} />
                    : section.id === 'services' ? <ServicesAdmin goHome={goHome} registerBack={registerBack} /> : section.id === 'specialists' ? <SpecialistsAdmin goHome={goHome} registerBack={registerBack} /> : section.id === 'reviews'
                    ? <ReviewsAdmin goHome={goHome} registerBack={registerBack} />
                    : <WorksAdmin goHome={goHome} registerBack={registerBack} />}
                </ChunkBoundary>
              ) : section?.id === 'contacts' ? <ContactsAdmin goHome={goHome} registerBack={registerBack} /> : (
                <>
                  <h1 id="admin-title" className="mb-4 text-2xl font-medium sm:text-3xl">Панель управления</h1>
                  <nav aria-labelledby="admin-title">
                    <ul className="grid gap-3 sm:grid-cols-2">
                      {sections.map((item) => (
                        <li key={item.id}>
                          <button
                            id={item.id}
                            className="admin-card admin-section flex min-h-23 w-full items-center justify-between gap-3 rounded-3xl p-4 text-left sm:p-5"
                            onClick={() => {
                              lastSection.current = item
                              setSection(item)
                            }}
                          >
                            <span>
                              <span className="block text-lg font-medium">{item.title}</span>
                              <span className="admin-muted mt-1 block text-sm">{item.detail}</span>
                            </span>
                            <span className="admin-arrow grid size-10 shrink-0 place-items-center rounded-full" aria-hidden="true">→</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  </nav>
                </>
              )}
              {confirmation && <AdminDialog title={confirmation.title} onCancel={() => confirm(undefined)}>
                <div className="flex flex-wrap gap-2">
                  <button className="work-button" onClick={() => confirm(undefined)}>Отмена</button>
                  <button className="work-button work-danger" onClick={() => {
                    confirm(undefined)
                    confirmation.accept()
                  }}>{confirmation.label ?? 'Удалить'}</button>
                </div>
              </AdminDialog>}
            </ConfirmationContext>
          )}
        </div>
      </div>
    </main>
  )
}
