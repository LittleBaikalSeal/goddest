import { Prices, acnePrices } from '../features/prices'
import { Works } from '../features/works/showcase'
import { Reviews } from '../features/reviews/showcase'
import type { getService } from '../features/services'
import { ServiceDetail, ServiceQuestions } from '../features/services/site'
import { Specialists } from '../features/specialists/site'
import { Booking } from '../features/booking'

export function ServicePage({ slug, service }: { slug: string; service: NonNullable<ReturnType<typeof getService>> }) {
  return <>
    <ServiceDetail slug={slug} service={service} />
    <Prices mode="section" entries={slug === 'acne' ? acnePrices : [[service.title, service.price, '']]} />
    {(slug === 'skin-lesion-removal' || slug === 'hair-removal') && <ServiceQuestions />}
    <Booking decorated />
    <Specialists />
    <Works />
    <Reviews />
  </>
}
