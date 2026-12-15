import { useDesktop } from '../shared/hooks/useDesktop'
import { Prices, consultations, acnePrices } from '../features/prices'
import { Articles } from '../features/articles'
import { Promotions } from '../features/promotions'
import { Header } from './layout/Header'
import { Works, usePublishedWorks } from '../features/works/site'
import { Reviews } from '../features/reviews/site'
import { ConsultationInfo, ServiceDetail, ServiceQuestions, type getService, ServiceCatalogueHero, Services } from '../features/services/site'
import { Specialists } from '../features/specialists/site'
import { Hero } from '../features/home'
import { Booking } from '../features/booking'
import { Footer } from '../features/footer'

export function ServicesPage() {
  return <>
    <ServiceCatalogueHero />
    <Prices catalogue />
    <Promotions />
  </>
}

export function PricesPage() {
  return <>
    <Prices />
    <div className="interior-section"><Promotions /></div>
  </>
}

export function ConsultationPage({ index }: { index: number }) {
  const works = usePublishedWorks()
  return <>
    <ServiceCatalogueHero selected={index} />
    <ConsultationInfo title={consultations[index][0]} />
    <Prices catalogue related entries={consultations.filter((_, i) => i !== index)} />
    <Works {...works} showcase />
    <Promotions />
  </>
}

export function ServicePage({ slug, service }: { slug: string; service: NonNullable<ReturnType<typeof getService>> }) {
  const works = usePublishedWorks()

  return <>
    <ServiceDetail slug={slug} service={service} />
    <Prices entries={slug === 'acne' ? acnePrices : [[service.title, service.price, '']]} section />
    {(slug === 'skin-lesion-removal' || slug === 'hair-removal') && <ServiceQuestions />}
    <Booking decorated />
    <Specialists />
    <Works {...works} />
    <Reviews />
  </>
}

export function HomePage() {
  const desktop = useDesktop()
  const works = usePublishedWorks()
  return (
    <div className="home-page">
      <main>
        <Hero header={<Header />} />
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

export function NotFoundPage() {
  return (
    <section className="interior-content text-center">
      <h1 className="text-3xl">Страница не найдена</h1>
      <a className="mt-8 inline-block underline" href="/">Вернуться на главную</a>
    </section>
  )
}
