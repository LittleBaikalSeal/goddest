import { priceText, type Service } from './catalogue'
import { detailArtwork, slideArtwork, type CatalogueSlide } from './catalogueSlides'

export { ServiceInfo } from './components/ServiceInfo'
export { ServiceCatalogueHero } from './components/ServiceCatalogueHero'

function baseSlide(s: Service): CatalogueSlide {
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

export function serviceSlide(service: Service): CatalogueSlide {
  const slide = baseSlide(service)
  if (slide.photo && !slide.pairedPortraits) slide.artwork = detailArtwork(service.slug, slide.photo)
  return slide
}

export function catalogueHeroSlides(services: Service[]) {
  const mobileSlides = services.map(baseSlide)
  const slides = services.flatMap<CatalogueSlide>((service, index) => {
    const item = mobileSlides[index]
    const artwork = service.cardImage && slideArtwork(service.slug, service.cardImage)
    if (service.slug === 'integrative') return artwork ? [item, { ...item, artwork }] : [item]
    return artwork ? [{ ...item, artwork }] : []
  })
  return { slides: slides.length ? slides : mobileSlides, mobileSlides }
}
