import { useDesktop } from '../shared/hooks/useDesktop'
import { AboutPage } from '../features/about/AboutPage'
import { ContactsPage } from '../features/contacts/ContactsPage'
import { JobsPage } from '../features/jobs/JobsPage'
import { LegalPage } from '../features/legal/LegalPage'
import { Prices } from '../features/prices/Prices'
import { ArticleDetail, ArticleList } from '../features/articles/ArticlePages'
import { articles } from '../features/articles/data'
import { jobs } from '../features/jobs/data'
import { ConsultationInfo } from '../features/services/components/ConsultationInfo'
import { consultations, consultationSlugs, acnePrices } from '../features/prices/data'
import { LoyaltyPage, PromotionsPage } from '../features/promotions/PromotionPages'
import { getOffer } from '../features/promotions/data'
import { ReviewsPage } from '../features/reviews/components/ReviewsPage'
import { ServiceDetail, ServiceQuestions } from '../features/services/components/ServiceDetail'
import { getService } from '../features/services/detailData'
import { SpecialistsPage } from '../features/specialists/components/SpecialistsPage'
import { InteriorPage } from './InteriorPage'
import { WorksGallery } from '../features/works/components/WorksGallery'
import { Hero } from '../features/home/components/Hero'
import { Works } from '../features/works/components/Works'
import { usePublishedWorks } from '../features/works/usePublishedWorks'

import { Specialists } from '../features/specialists/components/Specialists'

import { ServiceCatalogueHero } from '../features/services/components/ServiceCatalogueHero'
import { Services } from '../features/services/components/Services'

import { Promotions } from '../features/promotions/components/Promotions'
import { Reviews } from '../features/reviews/components/Reviews'
import { Articles } from '../features/articles/components/Articles'
import { Booking } from '../features/booking/components/Booking'
import { Footer } from '../features/footer/components/Footer'

const pages = {
  '/services': { title: 'Услуги', active: 'Услуги', booking: true, decorated: true, Content: ServicesPage },
  '/works': { title: 'Работы — до и после', active: 'Услуги', booking: true, decorated: true, Content: WorksGallery },
  '/specialists': { title: 'Специалисты', active: 'Специалисты', booking: true, Content: SpecialistsPage },
  '/prices': { title: 'Цены', active: 'Цены', booking: true, decorated: true, Content: Prices },
  '/promotions': { title: 'Акции', active: 'Акции', booking: true, decorated: true, Content: PromotionsPage },
  '/about': { title: 'О центре', active: 'О центре', booking: true, decorated: true, Content: AboutPage },
  '/reviews': { title: 'Отзывы', active: 'Отзывы', booking: true, Content: ReviewsPage },
  '/contacts': { title: 'Контакты', active: 'Контакты', booking: true, Content: ContactsPage },
  '/articles': { title: 'Статьи', Content: ArticleList },
  '/jobs': { title: 'Вакансии', Content: JobsPage },
  '/loyalty': { title: 'Система лояльности', Content: LoyaltyPage },
  '/legal': { title: 'Правовая информация', Content: LegalPage },
}

export default function App() {
  const desktop = useDesktop()
  const path = window.location.pathname.replace(/\/$/, '')
  if (Object.hasOwn(pages, path)) {
    const { Content, ...page } = pages[path as keyof typeof pages]
    const booking = 'booking' in page && !(desktop && (path === '/reviews' || path === '/contacts'))
    return <InteriorPage title={page.title} active={'active' in page ? page.active : undefined} booking={booking}>
      <Content />
      {path === '/prices' && <div className="interior-section"><Promotions /></div>}
      {booking && <Booking decorated={'decorated' in page || (desktop && path === '/specialists')} />}
    </InteriorPage>
  }

  const [, group, slug] = path.split('/')
  if (group === 'services' && slug && path === `/services/${slug}`) {
    const index = consultationSlugs.findIndex(value => value === slug)
    if (index >= 0) return <ConsultationPage index={index} />
    const service = getService(slug)
    if (service) return <ServicePage slug={slug} service={service} />
  }
  if (group === 'promotions' && slug && path === `/promotions/${slug}`) {
    const offer = getOffer(slug)
    if (offer) return <InteriorPage title={offer.title} active="Акции" booking>
      <PromotionsPage offer={offer} />
      <Booking decorated detail />
    </InteriorPage>
  }

  if (group === 'jobs' && slug && path === `/jobs/${slug}`) {
    const job = jobs.find(item => item.slug === slug)
    if (job) return <InteriorPage title={job.title}><JobsPage job={job} /></InteriorPage>
  }
  if (group === 'articles' && slug && path === `/articles/${slug}`) {
    const article = articles.find(item => item.id === slug)
    if (article) return <InteriorPage title={article.title}><ArticleDetail article={article} /></InteriorPage>
  }

  if (path) return <InteriorPage title="Страница не найдена">
    <section className="interior-content text-center">
      <h1 className="text-3xl">Страница не найдена</h1>
      <a className="mt-8 inline-block underline" href="/">Вернуться на главную</a>
    </section>
  </InteriorPage>
  return <HomePage />
}

function ServicesPage() {
  return <>
    <ServiceCatalogueHero />
    <Prices catalogue />
    <Promotions />
  </>
}

function ConsultationPage({ index }: { index: number }) {
  const works = usePublishedWorks()
  return <InteriorPage title={consultations[index][0]} active="Услуги" booking>
    <ServiceCatalogueHero selected={index} />
    <ConsultationInfo title={consultations[index][0]} />
    <Prices catalogue related entries={consultations.filter((_, i) => i !== index)} />
    <Works {...works} showcase />
    <Promotions />
    <Booking decorated detail />
  </InteriorPage>
}

function ServicePage({ slug, service }: { slug: string; service: NonNullable<ReturnType<typeof getService>> }) {
  const works = usePublishedWorks()

  return <InteriorPage title={service.title} active="Услуги" booking>
    <ServiceDetail slug={slug} service={service} />
    <Prices entries={slug === 'acne' ? acnePrices : [[service.title, service.price, '']]} section />
    {(slug === 'skin-lesion-removal' || slug === 'hair-removal') && <ServiceQuestions />}
    <Booking decorated />
    <Specialists />
    <Works {...works} />
    <Reviews />
  </InteriorPage>
}

function HomePage() {
  const desktop = useDesktop()
  const works = usePublishedWorks()
  return (
    <div className="home-page">
      <main>
        <Hero />
        <Works {...works} showcase={desktop} />
        <Specialists />
        <Services />
        <Reviews />
        <Promotions />
        <Articles />
        <Booking decorated />
      </main>
      <Footer />
    </div>
  )
}
