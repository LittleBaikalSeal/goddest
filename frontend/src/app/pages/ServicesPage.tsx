import { Prices } from '../../features/prices'
import { Promotions } from '../../features/promotions/showcase'
import type { Catalogue } from '../../features/services'
import { catalogueHeroSlides, ServiceCatalogueHero } from '../../features/services/consultations'

export function ServicesPage({ data }: { data: Catalogue }) {
  return (
    <>
      <ServiceCatalogueHero {...catalogueHeroSlides(data.services)} />
      <Prices mode="catalogue" data={data} />
      <Promotions mode="services" />
    </>
  )
}
