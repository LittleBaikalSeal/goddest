import { Specialists } from '../../features/specialists/site'
import { EquipmentCarousel, PageVideos } from '../../features/about'
import { Booking, bookingSectionEnabled } from '../../features/booking'
import { Articles } from '../../features/articles/showcase'
import { ServiceReviews } from '../../features/reviews/showcase'
import { Prices } from '../../features/prices/site'
import { Promotions } from '../../features/promotions/showcase'
import { ServiceQuestions, SpaCertificate } from '../../features/services/site'
import { Works } from '../../features/works/showcase'
import { ProcedureHero, ServiceInfo } from '../../features/services/consultations'
import type { Catalogue, Service } from '../../features/services'

export function ServicePage({ data, service, treatment }: { data: Catalogue; service: Service; treatment: boolean }) {
  const certificate = service.slug === 'spa' && service.details.find(d => d.role === 'certificate')
  const works = <Works showcase serviceId={service.id} hideEmpty={treatment} />
  const questions = <ServiceQuestions questions={service.details.filter(d => d.role === 'question')} />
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
          <ServiceInfo slug={service.slug} description={service.description || service.summary} details={service.details.filter(d => !d.role)} />
          {treatment ? questions : works}
          <Prices mode="procedure" slug={service.slug} treatment={treatment} />
          {treatment ? works : questions}
          {certificate && <SpaCertificate detail={certificate} />}
          {!!service.equipmentIds.length && <EquipmentCarousel ids={service.equipmentIds} />}
          {treatment && bookingSectionEnabled && <Booking decorated />}
          {!!service.specialistIds.length && <Specialists ids={service.specialistIds} treatment={treatment} />}
          {!treatment && <Promotions mode="service" serviceId={service.id} />}
          {!!service.videos?.length && <PageVideos kind="service" key={service.id}
            cover={service.heroImage ?? service.cardImage} videos={service.videos} />}
          {!!service.articleIds?.length && <Articles variant="service" ids={service.articleIds} />}
        </>
      )}
    </ServiceReviews>
  )
}
