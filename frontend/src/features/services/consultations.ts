import { priceText, procedureTitle, showcase, type Service } from './catalogue'
import { slideArtwork, type CatalogueSlide } from './catalogueSlides'

export { ProcedureHero } from './components/ProcedureHero'
export { isServiceDesign } from './procedureFrames'
export { ServiceInfo } from './components/ServiceInfo'
export { ServiceCatalogueHero } from './components/ServiceCatalogueHero'

function serviceSlide(s: Service): CatalogueSlide {
  return {
    id: s.id,
    title: s.catalogueTitle || procedureTitle(s),
    price: priceText({ amount: s.catalogueAmount, priceFrom: s.cataloguePriceFrom }),
    code: s.catalogueMedicalCode,
    artwork: s.catalogueImage ? undefined : slideArtwork(s.slug, s.cardImage),
    pairedPortraits: s.catalogueImage ? s.cataloguePairedPortraits : s.pairedPortraits,
    photo: s.catalogueImage || s.heroImage || s.cardImage || undefined,
    description: s.cataloguePriceItemId ? undefined : s.summary || undefined,
  }
}

export function catalogueHeroSlides(services: Service[]) {
  return { slides: showcase(services, 'cataloguePosition').map(serviceSlide) }
}
