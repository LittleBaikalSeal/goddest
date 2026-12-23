import type { ReactNode } from 'react'
import { isHttpUrl } from '../../shared/api/validation'
import type { DrawBackdrop } from '../../shared/ui/glass/glassLens'
import { GlassArrows } from '../../shared/ui/glass/GlassArrowButton'
import { useCarouselDrag } from '../../shared/hooks/useCarouselDrag'
import { ArrowIcon } from '../../shared/ui/ArrowLink'
import { useDesktop } from '../../shared/hooks/useDesktop'
import './AboutContent.css'

export function AboutCarousel<T>({ items, label, className, renderSlide, stacked = false, drawBackdrop }: {
  drawBackdrop?: DrawBackdrop
  stacked?: boolean; items: readonly T[]; label: string; className: string; renderSlide: (item: T, index: number) => ReactNode
}) {
  const desktop = useDesktop()
  const { position: dragPosition, deck, gestures, align } = useCarouselDrag(
    items.length, width => desktop && stacked ? -Math.min(.5, 560 / width) : -1, { mouseDrag: true },
  )
  if (!items.length) return null
  const multiple = items.length > 1
  const position = multiple ? dragPosition : 0
  const active = Math.round(position)
  const base = Math.floor(position)
  const first = multiple ? base - 1 : 0
  const wrap = (index: number) => ((index % items.length) + items.length) % items.length
  const turn = (direction: -1 | 1) => align(active + direction)

  return <div className={`about-carousel ${className}`} role="region" aria-label={label} tabIndex={multiple ? 0 : undefined} onKeyDown={!multiple ? undefined : event => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
    event.preventDefault()
    turn(event.key === 'ArrowLeft' ? -1 : 1)
  }}>
    <div ref={deck} className="about-carousel-deck" {...gestures}>
      {Array.from({ length: multiple ? 4 : 1 }, (_, offset) => {
        const slide = first + offset
        const index = wrap(slide)
        return <div className="about-carousel-slide" key={slide} inert={slide !== active}
          style={stacked
            ? { opacity: slide === base ? 1 : slide === base + 1 ? position - base : 0 }
            : { translate: `${(slide - position) * 100}%` }}>
          {renderSlide(items[index], index)}
        </div>
      })}
    </div>
    {multiple && <div className="about-carousel-arrows glass-arrows-scaled">
      <GlassArrows plain backgroundRef={drawBackdrop ? deck : undefined} drawBackdrop={drawBackdrop} previousLabel={`Предыдущий слайд: ${label}`} nextLabel={`Следующий слайд: ${label}`} onMove={turn} />
    </div>}
    <span className="sr-only" role="status">Слайд {wrap(active) + 1} из {items.length}</span>
  </div>
}

export function Diplomas({ certificates }: { certificates: string[] }) {
  return <AboutCarousel items={certificates} label="Дипломы специалистов" className="about-diplomas"
    renderSlide={(src, index) => <a href={src} target="_blank" rel="noreferrer" draggable={false}
      aria-label={`Диплом ${index + 1} в полном разрешении`}>
      <img src={src} draggable={false} alt={`Диплом ${index + 1}`} loading="lazy" decoding="async" />
    </a>} />
}

export function EducationText() {
  return <div>
    <h2>Образование<br /> и квалификация</h2>
    <p>Наши специалисты регулярно проходят обучение и совершенствуют профессиональные навыки</p>
  </div>
}

const shopUrl = import.meta.env.VITE_SHOP_URL
const fallbackShop = isHttpUrl(shopUrl) && shopUrl.startsWith('https://') ? shopUrl : undefined

// Only the desktop heading links to the shop itself. On mobile the action
// belongs to the front product, including its explicit null URL.
export function CareHeading({ productUrl: href = fallbackShop }: { productUrl?: string | null }) {
  const label = <>Магазин <span><ArrowIcon /></span></>
  return <>
    <div>
      <h2>Долголетие - биохакинг</h2>
      <p>Собственное производство линейки качественных товаров для ежедневного пользования.</p>
    </div>
    {href ? <a href={href} className="about-shop button-feedback button-feedback-dark">{label}</a> :
      <button type="button" className="about-shop cursor-not-allowed" disabled title="Магазин пока недоступен">{label}</button>}
  </>
}
