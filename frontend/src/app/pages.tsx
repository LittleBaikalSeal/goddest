import type { ReactNode } from 'react'
import { Articles } from '../features/articles/showcase'
import { ServiceReviews } from '../features/reviews/showcase'
import { Prices } from '../features/prices'
import { Promotions } from '../features/promotions/showcase'
import { ServiceQuestions } from '../features/services/site'
import { Works } from '../features/works/showcase'
import {
  catalogueHeroSlides,
  serviceSlide,
  hasProcedureHero,
  ProcedureHero,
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
  const procedure = hasProcedureHero(service)
  const onNavigate = data.services.length > 1 ? navigateService : undefined
  function navigateService(step: number) {
    const index = data.services.findIndex(item => item.id === service.id)
    const next = data.services[(index + step + data.services.length) % data.services.length]
    window.location.assign('/services/' + next.slug)
  }

  const content = (rating: ReactNode) => (
    <>
      {procedure
        ? <ProcedureHero reviews={rating} service={service} onNavigate={onNavigate} />
        : <ServiceCatalogueHero detail={detail} compactTitle={detail.title.length > 36} onNavigate={onNavigate} />}
      <ServiceInfo slug={service.slug} description={service.description} details={service.details} />
      <Works showcase serviceId={service.id} />
      <Prices mode={procedure ? "procedure" : "other"} data={data} service={service} />
      <ServiceQuestions slug={service.slug} />
      <Promotions mode="service" />
      <Articles variant="service" />
    </>
  )
  return procedure ? <ServiceReviews id={service.id}>{content}</ServiceReviews> : content(null)
}
