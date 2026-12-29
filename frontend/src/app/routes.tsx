import { getLoyalty, getBonusOffer } from '../features/loyalty'
import { getCatalogue } from '../features/services'
import { detailPattern, pagePaths } from '../../../shared/site-routes.mjs'
import type { InteriorPageProps } from './layout/InteriorPage'

const pages: Record<string, () => Promise<InteriorPageProps>> = {
  [pagePaths.services]: async () => {
    const { ServicesPage } = await import('./pages/ServicesPage')
    return { title: 'Услуги', active: 'Услуги', booking: 'decorated', layout: 'services', children: <ServicesPage data={await getCatalogue()} /> }
  },
  [pagePaths.works]: async () => {
    const { WorksGallery } = await import('../features/works/site')
    return { title: 'Работы — до и после', active: 'Работы', booking: 'decorated', layout: 'works', children: <WorksGallery services={(await getCatalogue()).services} /> }
  },
  [pagePaths.specialists]: async () => {
    const { SpecialistsSitePage } = await import('./pages/SpecialistsSitePage')
    return { title: 'Специалисты', active: 'Специалисты', booking: 'decorated', layout: 'specialists', children: <SpecialistsSitePage /> }
  },
  [pagePaths.prices]: async () => {
    const { PricesPage } = await import('./pages/PricesPage')
    return { title: 'Цены', active: 'Цены', booking: 'decorated', children: <PricesPage /> }
  },
  [pagePaths.promotions]: async () => {
    const { PromotionsPage } = await import('../features/promotions')
    return { title: 'Акции', active: 'Акции', booking: 'decorated', layout: 'promotions', children: <PromotionsPage /> }
  },
  [pagePaths.about]: async () => {
    const { AboutSitePage } = await import('./pages/AboutSitePage')
    return { title: 'О центре', active: 'О центре', booking: 'decorated', layout: 'about', children: <AboutSitePage /> }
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
    const { LoyaltySitePage } = await import('./pages/LoyaltySitePage')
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
  if (group === 'equipment') {
    const { getEquipment } = await import('../features/about')
    const equipment = await getEquipment()
    const item = equipment.find(entry => entry.slug === slug)
    if (!item) return
    const { EquipmentPage } = await import('./pages/EquipmentPage')
    return {
      title: item.title, active: 'О центре', layout: 'about', booking: 'decorated',
      children: <EquipmentPage item={item} items={equipment} />,
    }
  }
  if (group === 'specialists') {
    const [{ getSpecialist }, { SpecialistPage }] = await Promise.all([
      import('../features/specialists/site'), import('./pages/SpecialistPage'),
    ])
    const profile = await getSpecialist(slug)
    if (profile) return {
      title: profile.surname + ' ' + profile.given, active: 'Специалисты', layout: 'specialists', booking: 'decorated',
      children: <SpecialistPage profile={profile} />,
    }
  }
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
      const [{ ServicePage }, { isServiceDesign }] = await Promise.all([
        import('./pages/ServicePage'), import('../features/services/consultations'),
      ])
      const treatment = isServiceDesign(service.slug)
      return {
        title: service.title, active: 'Услуги', booking: treatment ? 'inline' : 'decorated', layout: 'service',
        children: <ServicePage data={data} service={service} treatment={treatment} />,
      }
    }
    const redirect = data.redirects.find(entry => entry.slug === slug)
    if (redirect) {
      const url = new URL(window.location.href)
      url.pathname = '/services/' + encodeURIComponent(redirect.targetSlug)
      url.searchParams.delete('priceCategory')
      url.searchParams.set('priceItem', redirect.priceItemId)
      url.hash = 'prices'
      window.location.replace(url)
      return { title: 'Переход к позиции прайса', children: null }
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
