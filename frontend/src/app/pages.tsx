import { useDesktop } from '../shared/hooks/useDesktop'
import { Prices, consultations, consultationCode, consultationSlugs, acnePrices } from '../features/prices'
import { Articles } from '../features/articles'
import { BonusIntro, LoyaltyPage, Promotions } from '../features/promotions'
import { Header } from './layout/Header'
import { Works } from '../features/works/site'
import { Reviews } from '../features/reviews/site'
import { ConsultationInfo, ServiceDetail, ServiceQuestions, type getService, ServiceCatalogueHero, Services } from '../features/services/site'
import { Specialists } from '../features/specialists/site'
import { Hero } from '../features/home'
import { Booking } from '../features/booking'
import { Footer } from '../features/footer'

const consultationSlides = consultations.map(([name, price, code = consultationCode], index) => ({
  title: index === 0 ? 'Интегративная консультация' : name,
  price,
  code,
  href: `/services/${consultationSlugs[index]}`,
}))

export function LoyaltySitePage() {
  const desktop = useDesktop()
  if (!desktop) return <LoyaltyPage />
  return <>
    <BonusIntro />
    <Prices catalogue related paginated bonus />
    <Promotions services />
  </>
}

export function ServicesPage() {
  return <>
    <ServiceCatalogueHero mobileSlides={consultationSlides} />
    <Prices catalogue paginated />
    <Promotions services />
  </>
}

export function PricesPage() {
  return <>
    <Prices />
    <div className="interior-section"><Promotions /></div>
  </>
}

export function ConsultationPage({ index }: { index: number }) {
  return <>
    <ServiceCatalogueHero detail={consultationSlides[index]} compactTitle={index !== 0} />
    <ConsultationInfo title={consultations[index][0]} />
    <Works showcase />
    <Prices catalogue related entries={consultations.filter((_, i) => i !== index)} />
    <Promotions />
  </>
}

export function ServicePage({ slug, service }: { slug: string; service: NonNullable<ReturnType<typeof getService>> }) {
  return <>
    <ServiceDetail slug={slug} service={service} />
    <Prices entries={slug === 'acne' ? acnePrices : [[service.title, service.price, '']]} section />
    {(slug === 'skin-lesion-removal' || slug === 'hair-removal') && <ServiceQuestions />}
    <Booking decorated />
    <Specialists />
    <Works />
    <Reviews />
  </>
}

export function HomePage() {
  const desktop = useDesktop()
  return (
    <div className="home-page">
      <main>
        <Hero header={<Header />} />
        <Works showcase={desktop} />
        <Specialists />
        <Services />
        <Reviews homeDesktop={desktop} />
        <Promotions homeDesktop={desktop} />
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
