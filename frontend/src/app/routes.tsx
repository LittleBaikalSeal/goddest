import { detailPattern, pagePaths } from '../../../shared/site-routes.mjs'
import type { InteriorPageProps } from './layout/InteriorPage'

const pages: Record<string, () => Promise<InteriorPageProps>> = {
  [pagePaths.services]: async () => {
    const { ServicesPage } = await import('./pages')
    return { title: 'Услуги', active: 'Услуги', booking: 'decorated', layout: 'services', children: <ServicesPage /> }
  },
  [pagePaths.works]: async () => {
    const { WorksGallery } = await import('../features/works/site')
    return { title: 'Работы — до и после', active: 'Услуги', booking: 'decorated', children: <WorksGallery /> }
  },
  [pagePaths.specialists]: async () => {
    const { SpecialistsPage } = await import('../features/specialists/site')
    return { title: 'Специалисты', active: 'Специалисты', booking: 'desktop-decorated', children: <SpecialistsPage /> }
  },
  [pagePaths.prices]: async () => {
    const [{ Prices }, { Promotions }] = await Promise.all([
      import('../features/prices'), import('../features/promotions/showcase'),
    ])
    return {
      title: 'Цены', active: 'Цены', booking: 'decorated',
      children: <><Prices /><div className="interior-section"><Promotions /></div></>,
    }
  },
  [pagePaths.promotions]: async () => {
    const { PromotionsPage } = await import('../features/promotions')
    return { title: 'Акции', active: 'Акции', booking: 'decorated', layout: 'promotions', children: <PromotionsPage /> }
  },
  [pagePaths.about]: async () => {
    const [{ AboutPage }, { Promotions }] = await Promise.all([
      import('../features/about'), import('../features/promotions/showcase'),
    ])
    return { title: 'О центре', active: 'О центре', booking: 'decorated', layout: 'about', children: <AboutPage promotions={<Promotions mode="about" />} /> }
  },
  [pagePaths.reviews]: async () => {
    const { ReviewsPage } = await import('../features/reviews/site')
    return { title: 'Отзывы', active: 'Отзывы', booking: 'desktop-decorated', layout: 'reviews', children: <ReviewsPage /> }
  },
  [pagePaths.contacts]: async () => {
    const { ContactsPage } = await import('../features/contacts/site')
    return { title: 'Контакты', active: 'Контакты', booking: 'mobile-only', children: <ContactsPage /> }
  },
  [pagePaths.articles]: async () => {
    const { ArticleList } = await import('../features/articles')
    return { title: 'Статьи', layout: 'articles', booking: 'desktop-only-decorated', children: <ArticleList /> }
  },
  [pagePaths.jobs]: async () => {
    const { JobsPage } = await import('../features/jobs')
    return { title: 'Вакансии', layout: 'jobs', children: <JobsPage /> }
  },
  [pagePaths.loyalty]: async () => {
    const { LoyaltySitePage } = await import('./LoyaltySitePage')
    return { title: 'Система лояльности', layout: 'loyalty', booking: 'desktop-only-decorated', children: <LoyaltySitePage /> }
  },
  [pagePaths.legal]: async () => {
    const { LegalPage } = await import('../features/legal')
    return { title: 'Правовая информация', layout: 'legal', children: <LegalPage /> }
  },
}

async function resolveDetail(group: string, slug: string): Promise<InteriorPageProps | undefined> {
  if (group === 'loyalty') {
    const [{ bonusServices }, { BonusServiceDetail }] = await Promise.all([
      import('../features/prices/catalogue'), import('../features/services/bonus'),
    ])
    const service = bonusServices.find(item => item.slug === slug)
    if (service) return {
      title: service.title + ' за баллы', booking: 'detail',
      children: <BonusServiceDetail service={service} />,
    }
  }
  if (group === 'services') {
    const [{ consultations, consultationSlugs }, { getService }] = await Promise.all([
      import('../features/prices/catalogue'), import('../features/services'),
    ])
    const index = consultationSlugs.indexOf(slug)
    if (index >= 0) {
      const { ConsultationPage } = await import('./pages')
      return {
        title: consultations[index][0], active: 'Услуги', booking: 'detail',
        children: <ConsultationPage index={index} />,
      }
    }
    const service = getService(slug)
    if (service) {
      const { ServicePage } = await import('./ServicePage')
      return {
        title: service.title, active: 'Услуги', booking: 'inline',
        children: <ServicePage slug={slug} service={service} />,
      }
    }
  }
  if (group === 'promotions') {
    const { getOffer, PromotionsPage } = await import('../features/promotions')
    const offer = getOffer(slug)
    if (offer) return {
      title: offer.title, active: 'Акции', booking: 'detail',
      children: <PromotionsPage offer={offer} />,
    }
  }
  if (group === 'jobs') {
    const { jobs, JobsPage } = await import('../features/jobs')
    const job = jobs.find(item => item.slug === slug)
    if (job) return { title: job.title, layout: 'jobs', children: <JobsPage job={job} /> }
  }
  if (group === 'articles') {
    const { articles, ArticleDetail } = await import('../features/articles')
    const article = articles.find(item => item.id === slug)
    if (article) return { title: article.title, children: <ArticleDetail article={article} /> }
  }
}

export async function resolveRoute(path: string): Promise<InteriorPageProps> {
  if (Object.hasOwn(pages, path)) return pages[path]()

  const parts = detailPattern.exec(path)
  if (parts) {
    const page = await resolveDetail(parts[1], parts[2])
    if (page) return page
  }
  return {
    title: 'Страница не найдена',
    children: (
      <section className="interior-content text-center">
        <h1 className="text-3xl">Страница не найдена</h1>
        <a className="mt-8 inline-block underline" href="/">Вернуться на главную</a>
      </section>
    ),
  }
}
