import { lazy, useCallback, useEffect, useRef, useState } from 'react'
import { telegram } from './telegram'
import { useAdminSession } from './useAdminSession'
import { ContactsAdmin } from './contacts/ContactsAdmin'
import { ChunkBoundary } from '../../shared/ui/ChunkBoundary'
import './admin.css'

const SpecialistsAdmin = lazy(() => import('./specialists/SpecialistsAdmin'))
const WorksAdmin = lazy(() => import('./works/WorksAdmin').then(module => ({ default: module.WorksAdmin })))
const ReviewsAdmin = lazy(() => import('./reviews/ReviewsAdmin').then(module => ({ default: module.ReviewsAdmin })))

const sections = [
  { id: 'reviews', title: 'Отзывы', detail: 'Публикации пациентов и медиа' },
  { id: 'works', title: 'Работы', detail: 'Фотографии до и после' },
  { id: 'specialists', title: 'Специалисты', detail: 'Карточки команды' },
  { id: 'services', title: 'Услуги', detail: 'Каталог и цены' },
  { id: 'contacts', title: 'Контакты', detail: 'Филиалы, график и фотографии' },
] as const

type Section = (typeof sections)[number]

export function AdminApp() {
  const { access, retry } = useAdminSession()
  const [theme, setTheme] = useState(telegram?.colorScheme)
  const [section, setSection] = useState<Section>()
  const title = useRef<HTMLHeadingElement>(null)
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
    const closeSection = () => (sectionBack.current ?? goHome)()
    back?.onClick(closeSection)
    back?.show()
    return () => {
      back?.offClick(closeSection)
      back?.hide()
    }
  }, [authorized, goHome, section])

  useEffect(() => {
    if (!authorized) return
    if (section) title.current?.focus()
    else if (lastSection.current) document.getElementById(lastSection.current.id)?.focus()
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
                <button className="admin-action mt-5 min-h-11 rounded-full px-5 text-sm" onClick={retry}>
                  Повторить
                </button>
              )}
            </section>
          )}

          {authorized && (
            <>
              {access.session.mode === 'development' && (
                <p className="admin-muted mb-3 text-xs">Локальный режим</p>
              )}
              {section?.id === 'specialists' || section?.id === 'reviews' || section?.id === 'works' ? (
                <ChunkBoundary key={section.id} className="admin-card space-y-4 rounded-3xl p-4">
                  {section.id === 'specialists' ? <SpecialistsAdmin goHome={goHome} registerBack={registerBack} /> : section.id === 'reviews'
                    ? <ReviewsAdmin goHome={goHome} registerBack={registerBack} />
                    : <WorksAdmin goHome={goHome} registerBack={registerBack} />}
                </ChunkBoundary>
              ) : section?.id === 'contacts' ? <ContactsAdmin goHome={goHome} registerBack={registerBack} /> : section ? (
                <section className="admin-card rounded-3xl p-5 sm:p-6">
                  <button
                    className="admin-action min-h-11 rounded-full px-5 text-sm"
                    onClick={() => setSection(undefined)}
                  >
                    ← Назад
                  </button>
                  <h1 ref={title} tabIndex={-1} className="mt-5 text-2xl font-medium">{section.title}</h1>
                  <p className="admin-muted mt-2 text-sm leading-relaxed">Раздел готовится к запуску.</p>
                </section>
              ) : (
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
            </>
          )}
        </div>
      </div>
    </main>
  )
}
