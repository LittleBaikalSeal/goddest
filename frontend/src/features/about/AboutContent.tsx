import { useRef, type ReactNode, type RefObject } from 'react'
import { GlassArrows } from '../../shared/ui/glass/GlassArrowButton'
import { useCarouselDrag } from '../../shared/hooks/useCarouselDrag'
import { ArrowIcon } from '../../shared/ui/ArrowLink'
import { useDesktop } from '../../shared/hooks/useDesktop'
import { diplomas } from './desktopData'
import './AboutContent.css'

export function AboutCarousel<T>({ items, label, className, renderSlide, stacked = false }: {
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
      <GlassArrows plain previousLabel={`Предыдущий слайд: ${label}`} nextLabel={`Следующий слайд: ${label}`} onMove={turn} />
    </div>}
    <span className="sr-only" role="status">Слайд {wrap(active) + 1} из {items.length}</span>
  </div>
}

export function Diplomas() {
  return <AboutCarousel items={diplomas} label="Дипломы специалистов" className="about-diplomas"
    renderSlide={(item, index) => <a href={item.original} target="_blank" rel="noreferrer" draggable={false}
      aria-label={`Диплом ${index + 1} в полном разрешении`}>
      {/* With object-fit: cover, 793em of height needs up to 1128em of source width. */}
      <img src={item.src} srcSet={item.srcSet} sizes="(width < 960px) min(100vw, 550px), min(59vw, 1360px)" draggable={false}
        alt={`Диплом ${index + 1}`} width={item.width} height={item.height} loading="lazy" decoding="async" />
    </a>} />
}

export function EducationText() {
  return <div>
    <h2>Образование<br /> и квалификация</h2>
    <p>Наши специалисты регулярно проходят обучение и совершенствуют профессиональные навыки</p>
  </div>
}

export function CareHeading({ dialog }: { dialog?: RefObject<HTMLDialogElement | null> }) {
  const localDialog = useRef<HTMLDialogElement>(null)
  const shop = dialog ?? localDialog
  return <>
    <div>
      <h2>Долголетие - биохакинг</h2>
      <p>Собственное производство линейки качественных товаров для ежедневного пользования.</p>
    </div>
    <button type="button" className="about-shop button-feedback button-feedback-dark" onClick={() => shop.current?.showModal()}>
      Магазин <span><ArrowIcon /></span>
    </button>
    <dialog ref={shop} aria-labelledby="about-shop-title" className="m-auto rounded-3xl p-8 text-center normal-case backdrop:bg-black/50">
      <h3 id="about-shop-title" className="text-2xl">Скоро! :)</h3>
      <form method="dialog" className="mt-4">
        <button className="interior-button interior-button-fixed button-feedback">Закрыть</button>
      </form>
    </dialog>
  </>
}
