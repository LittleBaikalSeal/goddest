import { useRef, type CSSProperties } from 'react'
import { SectionMarquee } from '../../../shared/ui/SectionMarquee'
import { GlassArrows } from '../../../shared/ui/glass/GlassArrowButton'
import { promotions as allOffers, type Offer } from '../data'
import { useCarouselDrag } from '../../../shared/hooks/useCarouselDrag'
import { useDesktop } from '../../../shared/hooks/useDesktop'
import glow from '../assets/promo-glow.svg'
import darkArrow from '../../../shared/assets/booking-arrow.svg'
import lightArrow from '../../../shared/assets/booking-light.svg'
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

type PromotionsProps =
  | { mode?: 'default' | 'home' | 'services' | 'catalogue' | 'about' | 'loyalty'; exclude?: never }
  | { mode: 'related'; exclude: Offer }

export function Promotions({ mode = 'default', exclude }: PromotionsProps) {
  const desktop = useDesktop()
  const bare = mode === 'catalogue' || mode === 'about'
  const services = mode === 'services'
  const showEffects = bare || (desktop && (mode === 'home' || services))
  const bookingHref = mode === 'loyalty' ? '/#booking' : '#booking'
  const promotions = allOffers.filter(item => item !== exclude)
  const { position: dragPosition, deck, gestures, align } = useCarouselDrag(promotions.length,
    () => window.matchMedia('(max-width: 959px)').matches ? -1 : -0.265,
    bare ? { wheelIdleMs: 55 } : undefined,
  )
  const stage = useRef<HTMLDivElement>(null)
  if (!promotions.length) return null
  const multiple = promotions.length > 1
  const position = multiple ? dragPosition : 0
  const active = Math.round(position)
  const wrap = (index: number) => ((index % promotions.length) + promotions.length) % promotions.length
  const turn = (direction: number) => align(active + direction)

  return (
    <section id="promotions" aria-labelledby="promotions-heading" className="promotions overflow-hidden" data-bare={bare} data-services={services}>
      <h2 id="promotions-heading" className="sr-only">Акции</h2>
      {!bare && <SectionMarquee centered title="Акции" subtitle="Протоколы" />}
      <div ref={stage} className="promo-stage" tabIndex={multiple ? 0 : undefined} role="region" aria-label="Карусель акций" onKeyDown={!multiple ? undefined : event => {
        if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
          event.preventDefault()
          turn(event.key === 'ArrowRight' ? 1 : -1)
        }
      }}>
        <div ref={deck} className="promo-deck" {...gestures}>
          {Array.from({ length: multiple ? 6 : 1 }, (_, slot) => {
            const index = multiple ? Math.floor(position) - 2 + slot : 0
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
                {showEffects && <img className="promo-glow" src={glow} alt="" />}
                <img className="promo-art" data-product={offer.id} src={offer.image} alt="" loading="lazy" />
                {showEffects && <div className="promo-blur" aria-hidden="true">
                  <img className="promo-art" data-product={offer.id} src={offer.image} alt="" loading="lazy" />
                </div>}
                <div className="promo-copy">
                  <time dateTime={offer.expires}>До {desktop
                    ? offer.expires.split('-').reverse().join('.')
                    : deadline.format(new Date(offer.expires)).replace(' г.', '')}</time>
                  <h3 aria-live={center ? 'polite' : undefined}>{desktop && mode !== 'about' ? offer.cardTitle ?? offer.title : offer.title}</h3>
                  <p>{offer.description}</p>
                </div>
                <div className="promo-footer">
                  <div className="promo-price">{offer.price} <del>{offer.oldPrice}</del></div>
                  <div className="promo-actions">
                    <a className="promo-terms" href={`/promotions/${offer.id}`}>{desktop ? 'Подробнее' : 'Условия'}</a>
                    <a href={bookingHref}>
                      Записаться <span><img src={center ? lightArrow : darkArrow} alt="" /></span>
                    </a>
                  </div>
                </div>
              </article>
            )
          })}
        </div>
        {multiple && <div className="promo-navigation">
          <GlassArrows plain
            backgroundRef={stage} drawBackdrop={drawPromotionBackdrop}
            previousLabel="Предыдущая акция" nextLabel="Следующая акция"
            onMove={turn}
          />
        </div>}
      </div>
    </section>
  )
}
