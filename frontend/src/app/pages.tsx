import { Prices, consultations, consultationCode, consultationSlugs } from '../features/prices'
import { Promotions } from '../features/promotions/showcase'
import { Works } from '../features/works/showcase'
import { ConsultationInfo, ServiceCatalogueHero } from '../features/services/consultations'

const consultationSlides = consultations.map(([name, price, code = consultationCode], index) => ({
  title: index === 0 ? 'Интегративная консультация' : name,
  price,
  code,
  href: `/services/${consultationSlugs[index]}`,
}))

export function ServicesPage() {
  return <>
    <ServiceCatalogueHero mobileSlides={consultationSlides} />
    <Prices mode="catalogue" />
    <Promotions mode="services" />
  </>
}

export function ConsultationPage({ index }: { index: number }) {
  return <>
    <ServiceCatalogueHero detail={consultationSlides[index]} compactTitle={index !== 0} />
    <ConsultationInfo title={consultations[index][0]} />
    <Works showcase />
    <Prices mode="related" entries={consultations.filter((_, i) => i !== index)} />
    <Promotions />
  </>
}
