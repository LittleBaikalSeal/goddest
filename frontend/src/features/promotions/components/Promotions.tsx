import { useRef, type CSSProperties } from 'react'
import { SectionMarquee } from '../../../shared/ui/SectionMarquee'
import { GlassIconButton } from '../../../shared/ui/glass/GlassIconButton'
import { promotions as allOffers, type Offer } from '../data'
import { useCarouselDrag } from '../../../shared/hooks/useCarouselDrag'
import glow from '../assets/promo-glow.svg'
import previous from '../../../shared/assets/arrow-left.svg'
import next from '../../../shared/assets/arrow-right.svg'
import darkArrow from '../assets/booking-dark.svg'
import lightArrow from '../assets/booking-light.svg'
import { drawPromotionBackdrop } from './drawPromotionBackdrop'
import './Promotions.css'

// Centers and angles of the five visible positions on the desktop artboard.
const centers = [-717, -492, 0, 481, 717]
const angles = [67, 52, 0, -52, -67]

function interpolate(stops: number[], offset: number) {
  const index = Math.max(0, Math.min(3, Math.floor(offset) + 2))
  return stops[index] + (stops[index + 1] - stops[index]) * (offset + 2 - index)
}

const deadline = new Intl.DateTimeFormat('ru', {
  day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC',
})

export function Promotions({ exclude, bare = false, bookingHref = "#booking" }: { exclude?: Offer; bare?: boolean; bookingHref?: string }) {
  const promotions = allOffers.filter(item => item !== exclude)
  const { position, deck, gestures, align } = useCarouselDrag(promotions.length,
    () => window.matchMedia('(max-width: 959px)').matches ? -1 : -0.265,
    bare ? { wheelIdleMs: 55 } : undefined,
  )
  const active = Math.round(position)
  const wrap = (index: number) => ((index % promotions.length) + promotions.length) % promotions.length
  const stage = useRef<HTMLDivElement>(null)
  const turn = (direction: number) => align(active + direction)

  return (
    <section id="promotions" aria-labelledby="promotions-heading" className="promotions overflow-hidden" data-bare={bare}>
      <h2 id="promotions-heading" className="sr-only">Акции</h2>
      {!bare && <SectionMarquee title="Акции" subtitle="Протоколы" />}
      <div ref={stage} className="promo-stage" tabIndex={0} role="region" aria-label="Карусель акций" onKeyDown={event => {
        if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
          event.preventDefault()
          turn(event.key === 'ArrowRight' ? 1 : -1)
        }
      }}>
        <div ref={deck} className="promo-deck" {...gestures}>
          {Array.from({ length: 6 }, (_, slot) => {
            const index = Math.floor(position) - 2 + slot
            const offset = index - position
            const distance = Math.abs(offset)
            const center = index === active
            const offer = promotions[wrap(index)]
            const style = {
              '--card-x': `${interpolate(centers, offset)}em`,
              '--card-angle': `${interpolate(angles, offset)}deg`,
              '--card-distance': Math.min(1, distance),
              '--card-scale': 1 - .18 * Math.min(1, distance),
              '--mobile-x': `${offset * 104}%`,
              opacity: Math.min(1, Math.max(0, 3 - distance)),
              zIndex: Math.round(100 - distance * 30),
            } as CSSProperties
            return (
              <article key={index} className="promo-card" style={style}
                data-position={center ? 'center' : offset < 0 ? 'left' : 'right'} inert={!center}>
                {bare && <img className="promo-glow" src={glow} alt="" />}
                <img className="promo-art" data-product={offer.id} src={offer.image} alt="" loading="lazy" />
                {bare && <div className="promo-blur" aria-hidden="true">
                  <img className="promo-art" data-product={offer.id} src={offer.image} alt="" />
                </div>}
                <div className="promo-copy">
                  <time dateTime={offer.expires}>До {deadline.format(new Date(offer.expires)).replace(' г.', '')}</time>
                  <h3 aria-live={center ? 'polite' : undefined}>{offer.title}</h3>
                  <p>{offer.description}</p>
                </div>
                <div className="promo-footer">
                  <div className="promo-price">{offer.price} <del>{offer.oldPrice}</del></div>
                  <div className="promo-actions">
                    <a className="promo-terms" href={`/promotions/${offer.id}`}>Условия</a>
                    <a href={bookingHref}>
                      Записаться <span><img src={center ? lightArrow : darkArrow} alt="" /></span>
                    </a>
                  </div>
                </div>
              </article>
            )
          })}
        </div>
        <div className="promo-navigation">
          <GlassIconButton backgroundRef={stage} drawBackdrop={drawPromotionBackdrop} ariaLabel="Предыдущая акция" onClick={() => turn(-1)}><img src={previous} alt="" /></GlassIconButton>
          <GlassIconButton backgroundRef={stage} drawBackdrop={drawPromotionBackdrop} ariaLabel="Следующая акция" onClick={() => turn(1)}><img src={next} alt="" /></GlassIconButton>
        </div>
      </div>
    </section>
  )
}
