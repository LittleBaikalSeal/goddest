import { Specialists } from '../../features/specialists/site'
import { EquipmentCarousel } from '../../features/about'
import { Articles } from '../../features/articles/showcase'
import { ServiceReviews } from '../../features/reviews/showcase'
import { Prices } from '../../features/prices/site'
import { Promotions } from '../../features/promotions/showcase'
import { ServiceQuestions } from '../../features/services/site'
import { Works } from '../../features/works/showcase'
import { ProcedureHero, ServiceInfo } from '../../features/services/consultations'
import type { Catalogue, Service } from '../../features/services'

export function ServicePage({ data, service }: { data: Catalogue; service: Service }) {
  const onNavigate = data.services.length > 1 ? navigateService : undefined
  function navigateService(step: number) {
    const index = data.services.findIndex(item => item.id === service.id)
    const next = data.services[(index + step + data.services.length) % data.services.length]
    window.location.assign('/services/' + next.slug)
  }

  return (
    <ServiceReviews id={service.id}>
      {rating => (
        <>
          <ProcedureHero reviews={rating} service={service} onNavigate={onNavigate} />
          <ServiceInfo slug={service.slug} description={service.description || service.summary} details={service.details} />
          <Works showcase serviceId={service.id} />
          <Prices mode="procedure" slug={service.slug} />
          <ServiceQuestions slug={service.slug} />
          {!!service.equipmentIds.length && <EquipmentCarousel ids={service.equipmentIds} />}
          {!!service.specialistIds.length && <Specialists ids={service.specialistIds} />}
          <Promotions mode="service" />
          <Articles variant="service" />
        </>
      )}
    </ServiceReviews>
  )
}
