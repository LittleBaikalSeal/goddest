import { priceText, type Service } from './catalogue'
import { procedureImage } from './procedureImages'
import { slideArtwork, type CatalogueSlide } from './catalogueSlides'

export { ProcedureHero } from './components/ProcedureHero'
export { ServiceInfo } from './components/ServiceInfo'
export { ServiceCatalogueHero } from './components/ServiceCatalogueHero'

export function hasProcedureHero(service: Service) {
  return !!procedureImage(service.slug)
}

export function serviceSlide(s: Service): CatalogueSlide {
  return {
    title: s.cardTitle || s.title,
    price: priceText(s),
    code: s.medicalCode,
    href: '/services/' + s.slug,
    pairedPortraits: s.pairedPortraits,
    photo: s.heroImage || undefined,
    description: s.summary || undefined,
  }
}

export function catalogueHeroSlides(services: Service[]) {
  const mobileSlides = services.map(serviceSlide)
  const slides = services.flatMap<CatalogueSlide>((service, index) => {
    const item = mobileSlides[index]
    const artwork = service.cardImage && slideArtwork(service.slug, service.cardImage)
    if (service.slug === 'integrative') return artwork ? [item, { ...item, artwork }] : [item]
    return artwork ? [{ ...item, artwork }] : []
  })
  return { slides: slides.length ? slides : mobileSlides, mobileSlides }
}
