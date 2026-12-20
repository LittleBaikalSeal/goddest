import { Prices } from '../features/prices'
import { Promotions } from '../features/promotions/showcase'
import { Specialists } from '../features/specialists/site'
import { ServiceQuestions } from '../features/services/site'
import { Works } from '../features/works/showcase'
import {
  catalogueHeroSlides,
  serviceSlide,
  ServiceInfo,
  ServiceCatalogueHero,
} from '../features/services/consultations'
import type { Catalogue, Service } from '../features/services'

export function ServicesPage({ data }: { data: Catalogue }) {
  return (
    <>
      <ServiceCatalogueHero {...catalogueHeroSlides(data.services)} />
      <Prices mode="catalogue" data={data} />
      <Promotions mode="services" />
    </>
  )
}

export function ServicePage({ data, service }: { data: Catalogue; service: Service }) {
  const detail = serviceSlide(service)
  return (
    <>
      <ServiceCatalogueHero detail={detail} compactTitle={detail.title.length > 36} />
      <ServiceInfo slug={service.slug} description={service.description} details={service.details} />
      <ServiceQuestions slug={service.slug} />
      {service.specialistIds.length > 0 && <Specialists ids={service.specialistIds} />}
      <Works showcase serviceId={service.id} />
      <Prices mode="other" data={data} service={service} />
      <Promotions />
    </>
  )
}
