import { getLoyalty, getBonusOffer } from '../features/loyalty'
import { getCatalogue } from '../features/services'
import { detailPattern, pagePaths } from '../../../shared/site-routes.mjs'
import type { InteriorPageProps } from './layout/InteriorPage'

const pages: Record<string, () => Promise<InteriorPageProps>> = {
  [pagePaths.services]: async () => {
    const { ServicesPage } = await import('./pages')
    return { title: 'Услуги', active: 'Услуги', booking: 'decorated', layout: 'services', children: <ServicesPage data={await getCatalogue()} /> }
  },
  [pagePaths.works]: async () => {
    const { WorksGallery } = await import('../features/works/site')
    return { title: 'Работы — до и после', active: 'Работы', booking: 'decorated', layout: 'works', children: <WorksGallery categories={(await getCatalogue())['service-categories']} /> }
  },
  [pagePaths.specialists]: async () => {
    const { SpecialistsPage } = await import('../features/specialists/site')
    return { title: 'Специалисты', active: 'Специалисты', booking: 'decorated', layout: 'specialists', children: <SpecialistsPage /> }
  },
  [pagePaths.prices]: async () => {
    const [{ Prices }, { Promotions }] = await Promise.all([
      import('../features/prices'), import('../features/promotions/showcase'),
    ])
    return {
      title: 'Цены', active: 'Цены', booking: 'decorated',
      children: <><Prices data={await getCatalogue()} /><div className="interior-section empty:hidden"><Promotions /></div></>,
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
    return { title: 'Отзывы', active: 'Отзывы', booking: 'decorated', layout: 'reviews', children: <ReviewsPage /> }
  },
  [pagePaths.contacts]: async () => {
    const { ContactsPage } = await import('../features/contacts/site')
    return { title: 'Контакты', active: 'Контакты', booking: 'mobile-only', layout: 'contacts', children: <ContactsPage /> }
  },
  [pagePaths.articles]: async () => {
    const { ArticleList } = await import('../features/articles')
    return { title: 'Статьи', layout: 'articles', booking: 'decorated', children: <ArticleList /> }
  },
  [pagePaths.jobs]: async () => {
    const { JobsPage } = await import('../features/jobs')
    return { title: 'Вакансии', layout: 'jobs-list', children: <JobsPage /> }
  },
  [pagePaths.loyalty]: async () => {
    const { LoyaltySitePage } = await import('./LoyaltySitePage')
    const data = await getLoyalty()
    if (!data) return notFound()
    return { title: data.program.title, layout: 'loyalty', booking: 'decorated', children: <LoyaltySitePage data={data} /> }
  },
  [pagePaths.legal]: async () => {
    const { LegalPage } = await import('../features/legal')
    return { title: 'Правовая информация', layout: 'legal', children: <LegalPage /> }
  },
}

async function resolveDetail(group: string, slug: string): Promise<InteriorPageProps | undefined> {
  if (group === 'loyalty') {
    const [service, { BonusServiceDetail }] = await Promise.all([
      getBonusOffer(slug), import('../features/services/bonus'),
    ])
    if (service) return {
      title: service.title + ' за баллы', booking: 'decorated',
      children: <BonusServiceDetail service={service} />,
    }
  }
  if (group === 'services') {
    const data = await getCatalogue()
    const service = data.services.find(s=>s.slug===slug)
    if (service) {
      const { ServicePage } = await import('./pages')
      return {
        title: service.title, active: 'Услуги', booking: 'decorated', layout: 'service',
        children: <ServicePage data={data} service={service} />,
      }
    }
  }
  if (group === 'promotions') {
    const { getOffer, PromotionsPage } = await import('../features/promotions')
    const offer = await getOffer(slug)
    if (offer) return {
      title: offer.title, active: 'Акции', booking: 'decorated', layout: 'promotion',
      children: <PromotionsPage offer={offer} />,
    }
  }
  if (group === 'jobs') {
    const { jobs, JobsPage } = await import('../features/jobs')
    const job = jobs.find(item => item.slug === slug)
    if (job) return { title: job.title, layout: 'jobs', children: <JobsPage job={job} /> }
  }
  if (group === 'articles') {
    const { getArticle, ArticleDetail } = await import('../features/articles')
    const article = await getArticle(slug)
    if (article) return { title: article.title, layout: 'article', children: <ArticleDetail article={article} /> }
  }
}

export async function resolveRoute(path: string): Promise<InteriorPageProps> {
  if (Object.hasOwn(pages, path)) return pages[path]()

  const parts = detailPattern.exec(path)
  if (parts) {
    const page = await resolveDetail(parts[1], parts[2])
    if (page) return page
  }
  return notFound()
}

function notFound(): InteriorPageProps {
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
