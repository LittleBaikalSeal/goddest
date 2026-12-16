import { useLayoutEffect } from 'react'
import { DetailHero } from '../../../shared/ui/DetailHero'
import { InteriorLink } from '../../../shared/ui/InteriorLink'
import masks from '../assets/aesthetics.webp'
import hardware from '../assets/hardware.webp'
import acne from '../assets/acne.webp'
import anesthesia from '../assets/injections.webp'
import massage from '../assets/massage.webp'
import spa from '../assets/spa.webp'
import './ServiceDetail.css'

const images: Record<string, string> = {
  masks, acne, anesthesia, pressotherapy: massage, 'spa-capsule': spa,
  'laser-biorevitalization': hardware, 'laser-lipolysis': hardware,
}

type BonusService = { slug: string; title: string; price: string }

export function BonusServiceDetail({ service }: { service: BonusService }) {
  useLayoutEffect(() => {
    if (window.location.hash === '#booking') document.getElementById('booking')?.scrollIntoView()
  }, [])

  return <section className="service-detail interior-content" aria-label="Услуга за бонусные баллы">
    <DetailHero title={service.title} className="service-detail-hero"
      media={<img src={images[service.slug]} alt="" />}
      actions={<>
        <p>{service.price}</p>
        <div>
          <InteriorLink href="/loyalty">Система лояльности</InteriorLink>
          <InteriorLink dark href="#booking">Записаться</InteriorLink>
        </div>
      </>}>
      <p className="mt-4">Оплата бонусными баллами</p>
    </DetailHero>
  </section>
}
