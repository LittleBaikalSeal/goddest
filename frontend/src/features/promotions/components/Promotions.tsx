import { InteriorLink } from '../../../shared/ui/InteriorLink'
import { ArrowLink } from '../../../shared/ui/ArrowLink'
import { useRef } from 'react'
import { SectionMarquee } from '../../../shared/ui/SectionMarquee'
import { GlassArrows } from '../../../shared/ui/glass/GlassArrowButton'
import { CatalogueMessage } from '../../../shared/ui/CatalogueToolbar'
import { rubles } from '../../services'
import { usePromotions, type Offer } from '../data'
import { promotionMotion } from '../promotionMotion'
import { useCarouselDrag } from '../../../shared/hooks/useCarouselDrag'
import { useDesktop } from '../../../shared/hooks/useDesktop'
import glow from '../assets/promo-glow.svg'
import { drawPromotionBackdrop } from './drawPromotionBackdrop'
import './Promotions.css'

const deadline = new Intl.DateTimeFormat('ru', {
  day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC',
})

type PromotionsProps =
  | { mode?: 'default' | 'home' | 'services' | 'catalogue' | 'about'; exclude?: never }
  | { mode: 'related'; exclude: Offer }

export function Promotions({ mode = 'default', exclude }: PromotionsProps) {
  const desktop = useDesktop()
  const bare = mode === 'catalogue' || mode === 'about'
  const services = mode === 'services'
  const showGlow = bare || (desktop && (mode === 'home' || services))
  const { items, error } = usePromotions()
  const promotions = items?.filter(item => item.id !== exclude?.id) ?? []
  const { position: dragPosition, deck, gestures, align, step } = useCarouselDrag(promotions.length,
    () => window.matchMedia('(max-width: 959px)').matches ? -1 : -0.265,
    {
      motion: promotionMotion,
      duration: desktop ? 420 : undefined,
      wheelSmoothingMs: desktop ? 52 : undefined,
      wheelIdleMs: desktop ? 120 : bare ? 55 : undefined,
    },
  )
  const stage = useRef<HTMLDivElement>(null)
  if (!promotions.length) {
    if (mode !== 'catalogue') return null
    return <CatalogueMessage>{error ? 'Не удалось загрузить акции.' : items ? 'Сейчас нет действующих акций.' : 'Загружаем акции…'}</CatalogueMessage>
  }
  const multiple = promotions.length > 1
  const position = multiple ? dragPosition : 0
  const active = Math.round(position)
  const wrap = (index: number) => ((index % promotions.length) + promotions.length) % promotions.length
  const turn = desktop ? step : (direction: number) => align(active + direction)

  return (
    <section id="promotions" aria-labelledby="promotions-heading" className="promotions overflow-hidden" data-bare={bare} data-services={services}>
      <h2 id="promotions-heading" className="sr-only">Акции</h2>
      {!bare && <SectionMarquee centered title="Акции" subtitle="Скидки" />}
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
            const center = index === active
            const offer = promotions[wrap(index)]
            return (
              <article key={index} className="promo-card" data-index={index}
                data-position={center ? 'center' : offset < 0 ? 'left' : 'right'} inert={!center}>
                {showGlow && <img className="promo-glow" src={glow} alt="" />}
                <img className="promo-art" data-product={offer.slug} src={offer.image} alt="" loading="lazy" />
                {(desktop || bare) && <div className="promo-blur" aria-hidden="true">
                  <img className="promo-art" data-product={offer.slug} src={offer.image} alt="" loading="lazy" />
                </div>}
                <div className="promo-copy">
                  {offer.expires && <time dateTime={offer.expires}>До {desktop
                    ? offer.expires.split('-').reverse().join('.')
                    : deadline.format(new Date(offer.expires)).replace(' г.', '')}</time>}
                  <h3 aria-live={center ? 'polite' : undefined}>{desktop && mode !== 'about' ? offer.cardTitle ?? offer.title : offer.title}</h3>
                  <p>{offer.description}</p>
                </div>
                <div className="promo-footer">
                  {offer.amount !== null && <div className="promo-price">{rubles(offer.amount)} {offer.oldAmount !== null && <del>{rubles(offer.oldAmount)}</del>}</div>}
                  <div className="promo-actions scaled-actions">
                    <InteriorLink className={`interior-button-fixed promo-terms ${center ? 'button-feedback-light' : ''}`} href={`/promotions/${offer.slug}`}>{desktop ? 'Подробнее' : 'Условия'}</InteriorLink>
                    <ArrowLink href="#booking" light={center}>Записаться</ArrowLink>
                  </div>
                </div>
              </article>
            )
          })}
        </div>
        {multiple && <div className="promo-navigation glass-arrows-scaled">
          <GlassArrows plain
            mutationInterval={desktop ? 50 : 0}
            backgroundRef={stage} drawBackdrop={drawPromotionBackdrop}
            previousLabel="Предыдущая акция" nextLabel="Следующая акция"
            onMove={turn}
          />
        </div>}
      </div>
    </section>
  )
}
