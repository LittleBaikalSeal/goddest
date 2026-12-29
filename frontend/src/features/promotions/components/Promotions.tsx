import { bookingLink } from '../../booking'
import { MobileControls } from '../../../shared/ui/MobileCarousel'
import { BlurLayers } from '../../../shared/ui/BlurLayers'
import { InteriorLink } from '../../../shared/ui/InteriorLink'
import { ArrowLink } from '../../../shared/ui/ArrowLink'
import { useRef, type ReactNode } from 'react'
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

export function PromotionContent({ offer, children, active, fullTitle, numericDate = true }: {
  offer: Offer
  children: ReactNode
  active?: boolean
  fullTitle?: boolean
  numericDate?: boolean
}) {
  const Heading = active === undefined ? 'h2' : 'h3'
  return <>
    <div className="promo-copy">
      {offer.expires && <time dateTime={offer.expires}>До {numericDate
        ? offer.expires.split('-').reverse().join('.')
        : deadline.format(new Date(offer.expires)).replace(' г.', '')}</time>}
      <Heading aria-live={active ? 'polite' : undefined}>{fullTitle ? offer.title : offer.cardTitle ?? offer.title}</Heading>
      <p>{offer.description}</p>
    </div>
    <div className="promo-footer">
      {offer.amount !== null && <div className="promo-price">{rubles(offer.amount)} {offer.oldAmount !== null && <del>{rubles(offer.oldAmount)}</del>}</div>}
      <div className="promo-actions scaled-actions">{children}</div>
    </div>
  </>
}

type PromotionsProps =
  | { mode?: 'default' | 'home' | 'services' | 'catalogue' | 'about'; exclude?: never; serviceId?: never }
  | { mode: 'service'; serviceId?: string; exclude?: never }
  | { mode: 'related'; exclude: Offer; serviceId?: never }

export function Promotions({ mode: requestedMode = 'default', exclude, serviceId }: PromotionsProps) {
  const desktop = useDesktop()
  const mode = !desktop && requestedMode === 'about' ? 'home' : requestedMode
  const bare = mode === 'catalogue' || mode === 'about'
  const services = mode === 'services'
  const showcase = mode === 'home' || services || mode === 'catalogue'
  const pricePage = !desktop && mode === 'default'
  const showGlow = mode === 'about' || (desktop && showcase)
  const { items, error } = usePromotions()
  const promotions = items?.filter(item => item.id !== exclude?.id &&
    (!serviceId || !item.hasServiceLinks || item.serviceIds.includes(serviceId))) ?? []
  const { position: dragPosition, deck, gestures, step } = useCarouselDrag(promotions.length,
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

  return (
    <section id="promotions" aria-labelledby="promotions-heading" className="promotions overflow-hidden" data-bare={bare} data-services={services}>
      <h2 id="promotions-heading" className="sr-only">Акции</h2>
      {!bare && <SectionMarquee centered title="Акции" subtitle="Скидки" />}
      <div ref={stage} className="promo-stage" tabIndex={multiple ? 0 : undefined} role="region" aria-label="Карусель акций" onKeyDown={!multiple ? undefined : event => {
        if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
          event.preventDefault()
          step(event.key === 'ArrowRight' ? 1 : -1)
        }
      }}>
        <div ref={deck} className="promo-deck" {...gestures}>
          {Array.from({ length: multiple ? 6 : 1 }, (_, slot) => {
            const index = multiple ? Math.floor(position) - 2 + slot : 0
            const offset = index - position
            const center = index === active
            const offer = promotions[wrap(index)]
            const artwork = <img className="promo-art" data-product={offer.slug} src={offer.image} alt="" loading="lazy" />
            const device = !desktop && offer.slug === 'machine'
            const visible = Math.abs(index - active) <= 1
            return (
              <article key={index} className="promo-card" data-index={index}
                data-position={center ? 'center' : offset < 0 ? 'left' : 'right'} inert={!center}>
                {showGlow && <img className="promo-glow" src={glow} alt="" />}
                {device ? <>
                  <div className="promo-device">{artwork}</div>
                  <div className="promo-fade promo-fade-top" aria-hidden="true">{visible && <BlurLayers smooth />}</div>
                </> : artwork}
                {desktop
                  ? <div className="promo-blur" aria-hidden="true">{artwork}</div>
                  : <div className="promo-fade" aria-hidden="true">{visible && <BlurLayers smooth />}</div>}
                <PromotionContent offer={offer} active={center} numericDate={!pricePage} fullTitle={mode === 'about' || pricePage}>
                  <InteriorLink className={`interior-button-fixed promo-terms ${center ? 'button-feedback-light' : ''}`} href={`/promotions/${offer.slug}`}>Подробнее</InteriorLink>
                  {desktop && <ArrowLink href={bookingLink()} light={center}>Записаться</ArrowLink>}
                </PromotionContent>
              </article>
            )
          })}
        </div>
        {!desktop ? (
          <MobileControls href={bookingLink()} dark label="Записаться" previous="Предыдущая акция"
            next="Следующая акция" onMove={multiple ? step : undefined} />
        ) : multiple && <div className="promo-navigation glass-arrows-scaled">
          <GlassArrows plain
            mutationInterval={desktop ? 50 : 0}
            backgroundRef={stage} drawBackdrop={drawPromotionBackdrop}
            previousLabel="Предыдущая акция" nextLabel="Следующая акция"
            onMove={step}
          />
        </div>}
      </div>
    </section>
  )
}
