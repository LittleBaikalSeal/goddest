import { AboutPage } from '../features/about'
import { ContactsPage } from '../features/contacts'
import { JobsPage, jobs } from '../features/jobs'
import { LegalPage } from '../features/legal'
import { bonusServices, consultations, consultationSlugs } from '../features/prices'
import { ArticleDetail, ArticleList, articles } from '../features/articles'
import { Promotions, PromotionsPage, getOffer } from '../features/promotions'
import type { InteriorPageProps } from './layout/InteriorPage'
import { WorksGallery } from '../features/works/site'
import { ReviewsPage } from '../features/reviews/site'
import { BonusServiceDetail, getService } from '../features/services/site'
import { SpecialistsPage } from '../features/specialists/site'
import { ConsultationPage, LoyaltySitePage, NotFoundPage, PricesPage, ServicePage, ServicesPage } from './pages'

const pages: Record<string, InteriorPageProps> = {
  '/services': { title: 'Услуги', active: 'Услуги', booking: 'decorated', layout: 'services', children: <ServicesPage /> },
  '/works': { title: 'Работы — до и после', active: 'Услуги', booking: 'decorated', children: <WorksGallery /> },
  '/specialists': { title: 'Специалисты', active: 'Специалисты', booking: 'desktop-decorated', children: <SpecialistsPage /> },
  '/prices': { title: 'Цены', active: 'Цены', booking: 'decorated', children: <PricesPage /> },
  '/promotions': { title: 'Акции', active: 'Акции', booking: 'decorated', layout: 'promotions', children: <PromotionsPage /> },
  '/about': { title: 'О центре', active: 'О центре', booking: 'decorated', layout: 'about', children: <AboutPage promotions={<Promotions bare fullTitle />} /> },
  '/reviews': { title: 'Отзывы', active: 'Отзывы', booking: 'desktop-decorated', layout: 'reviews', children: <ReviewsPage /> },
  '/contacts': { title: 'Контакты', active: 'Контакты', booking: 'mobile-only', children: <ContactsPage /> },
  '/articles': { title: 'Статьи', layout: 'articles', booking: 'desktop-only-decorated', children: <ArticleList /> },
  '/jobs': { title: 'Вакансии', layout: 'jobs', children: <JobsPage /> },
  '/loyalty': { title: 'Система лояльности', layout: 'loyalty', booking: 'desktop-only-decorated', children: <LoyaltySitePage /> },
  '/legal': { title: 'Правовая информация', layout: 'legal', children: <LegalPage /> },
}

function resolveDetail(group: string, slug: string): InteriorPageProps | undefined {
  if (group === 'loyalty') {
    const service = bonusServices.find(item => item.slug === slug)
    if (service) return {
      title: service.title + ' за баллы', booking: 'detail',
      children: <BonusServiceDetail service={service} />,
    }
  }
  if (group === 'services') {
    const index = consultationSlugs.indexOf(slug)
    if (index >= 0) return {
      title: consultations[index][0], active: 'Услуги', booking: 'detail',
      children: <ConsultationPage index={index} />,
    }
    const service = getService(slug)
    if (service) return {
      title: service.title, active: 'Услуги', booking: 'inline',
      children: <ServicePage slug={slug} service={service} />,
    }
  }
  if (group === 'promotions') {
    const offer = getOffer(slug)
    if (offer) return {
      title: offer.title, active: 'Акции', booking: 'detail',
      children: <PromotionsPage offer={offer} />,
    }
  }
  if (group === 'jobs') {
    const job = jobs.find(item => item.slug === slug)
    if (job) return { title: job.title, layout: 'jobs', children: <JobsPage job={job} /> }
  }
  if (group === 'articles') {
    const article = articles.find(item => item.id === slug)
    if (article) return { title: article.title, children: <ArticleDetail article={article} /> }
  }
}

// The homepage has its own layout with the header inside Hero.
export function resolveRoute(pathname: string): InteriorPageProps | null {
  const path = pathname.replace(/\/$/, '')
  if (!path) return null
  if (Object.hasOwn(pages, path)) return pages[path]

  const parts = path.split('/')
  if (parts.length === 3 && parts[0] === '' && parts[2]) {
    const page = resolveDetail(parts[1], parts[2])
    if (page) return page
  }
  return { title: 'Страница не найдена', children: <NotFoundPage /> }
}
