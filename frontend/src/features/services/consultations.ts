import { priceText, procedureTitle, showcase, type Service } from './catalogue'
import { slideArtwork, type CatalogueSlide } from './catalogueSlides'

export { ProcedureHero } from './components/ProcedureHero'
export { isServiceDesign } from './procedureFrames'
export { ServiceInfo } from './components/ServiceInfo'
export { ServiceCatalogueHero } from './components/ServiceCatalogueHero'

function serviceSlide(s: Service): CatalogueSlide {
  return {
    id: s.id,
    title: procedureTitle(s),
    price: priceText(s),
    code: s.medicalCode,
    artwork: slideArtwork(s.slug, s.cardImage),
    pairedPortraits: s.pairedPortraits,
    photo: s.heroImage || s.cardImage || undefined,
    description: s.summary || undefined,
  }
}

export function catalogueHeroSlides(services: Service[]) {
  return { slides: showcase(services, 'cataloguePosition').map(serviceSlide) }
}
