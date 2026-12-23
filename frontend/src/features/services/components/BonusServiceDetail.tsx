import { bookingLink } from '../../booking'
import { DetailHero } from '../../../shared/ui/DetailHero'
import { InteriorLink } from '../../../shared/ui/InteriorLink'
import { formatPoints, type BonusOffer } from '../../loyalty'
import './ServiceDetail.css'

export function BonusServiceDetail({ service }: { service: BonusOffer }) {
  return <section className="service-detail interior-content" aria-label="Услуга за бонусные баллы">
    <DetailHero title={service.title} className="service-detail-hero"
      media={service.image && <img src={service.image} alt="" />}
      actions={<>
        <p>{formatPoints(service.points)}</p>
        <div>
          <InteriorLink href="/loyalty">Система лояльности</InteriorLink>
          <InteriorLink dark href={bookingLink()}>Записаться</InteriorLink>
        </div>
      </>}>
      {service.description && <p className="mt-4">{service.description}</p>}
      {service.conditions && <p className="mt-4">{service.conditions}</p>}
      <p className="mt-4">Оплата бонусными баллами</p>
    </DetailHero>
  </section>
}
