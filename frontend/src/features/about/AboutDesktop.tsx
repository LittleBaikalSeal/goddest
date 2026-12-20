import { BlurLayers } from '../../shared/ui/BlurLayers'
import { useRef, type ReactNode } from 'react'
import { CatalogueIntro } from '../../shared/ui/PageHeading'
import { SectionMarquee } from '../../shared/ui/SectionMarquee'
import { InteriorLink } from '../../shared/ui/InteriorLink'
import { GlassArrowButton, GlassArrows } from '../../shared/ui/glass/GlassArrowButton'
import { useCarouselDrag } from '../../shared/hooks/useCarouselDrag'
import { ArrowIcon } from '../../shared/ui/ArrowLink'
import {
  careArtwork, diplomas, educationArtwork, equipment, equipmentDescription, equipmentTags, teamArtwork,
  type Artwork, type Equipment,
} from './desktopData'
import './AboutDesktop.css'

function AboutArtwork({ artwork, eager = false }: { artwork: Artwork; eager?: boolean }) {
  const { src, frame: [left, top, width, height], crop, rotation = 0, opacity } = artwork
  return <div className="about-artwork" aria-hidden="true" style={{
    left: `${left}em`, top: `${top}em`, width: `${width}em`, height: `${height}em`,
    rotate: `${rotation}deg`, opacity, scale: artwork.mirror ? '-1 1' : undefined,
    filter: artwork.grayscale ? 'grayscale(1)' : undefined,
  }}>
    <img src={src} alt="" decoding="async" fetchPriority={eager ? 'high' : undefined} loading={eager ? 'eager' : 'lazy'} style={crop ? { transform: crop } : undefined} />
  </div>
}

function AboutCarousel<T>({ items, label, className, renderSlide, stacked = false }: {
  stacked?: boolean; items: readonly T[]; label: string; className: string; renderSlide: (item: T, index: number) => ReactNode
}) {
  // Crossfading equipment does not need a full viewport of travel per slide.
  const { position: dragPosition, deck, gestures, align } = useCarouselDrag(
    items.length, width => stacked ? -Math.min(.5, 560 / width) : -1, { mouseDrag: true },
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

function EquipmentCard({ item }: { item: Equipment }) {
  return <article className="about-equipment-card">
    <img className="about-equipment-scene" src={item.scene} alt="" width={1920} height={874}
      draggable={false} loading="lazy" decoding="async" />
    <div className="about-equipment-copy">
      <div>
        <ul className="about-equipment-tags">{equipmentTags.map(tag => <li key={tag}>{tag}</li>)}</ul>
        <h3>{item.title}</h3>
      </div>
      <p>{equipmentDescription}</p>
    </div>
  </article>
}

function Education() {
  return <div className="about-education about-frame">
    <div className="about-education-copy">
      <AboutArtwork artwork={educationArtwork} />
      <div>
        <h2>Образование<br /> и квалификация</h2>
        <p>Наши специалисты регулярно проходят обучение и совершенствуют профессиональные навыки</p>
      </div>
      <InteriorLink href="#booking">Консультация</InteriorLink>
    </div>
    <AboutCarousel items={diplomas} label="Дипломы специалистов" className="about-diplomas"
      renderSlide={(item, index) => <a href={item.original} target="_blank" rel="noreferrer" draggable={false}
        aria-label={`Диплом ${index + 1} в полном разрешении`}>
        {/* With object-fit: cover, 793em of height needs up to 1128em of source width. */}
        <img src={item.src} srcSet={item.srcSet} sizes="min(59vw, 1360px)" draggable={false}
          alt={`Диплом ${index + 1}`} width={item.width} height={item.height} loading="lazy" decoding="async" />
      </a>} />
  </div>
}

const productPrices = [[307, 485], [494, 712], [1257, 387], [1399, 638]] as const
const productArrows = [210.57, 668.57, 1120.57, 1561.57]

function HomeCare() {
  const dialog = useRef<HTMLDialogElement>(null)
  const openShop = () => dialog.current?.showModal()

  return <div className="about-care about-frame">
    <div className="about-care-ribbons" aria-hidden="true" />
    {careArtwork.map(({ src, frame: [left, top, width, height] }) => (
      <img key={src} className="about-care-product" src={src} alt="" width={width} height={height}
        loading="lazy" decoding="async" style={{ left: `${left}em`, top: `${top}em`, width: `${width}em` }} />
    ))}
    <div className="about-care-fade" aria-hidden="true" />
    <div className="about-care-heading">
      <div>
        <h2>Долголетие - биохакинг</h2>
        <p>Собственное производство линейки качественных товаров для ежедневного пользования.</p>
      </div>
      <button type="button" className="about-shop button-feedback button-feedback-dark" onClick={openShop}>
        Магазин <span><ArrowIcon /></span>
      </button>
    </div>
    {productPrices.map(([left, top]) => <div key={left} className="about-care-price" style={{ left: `${left}em`, top: `${top}em` }}>
      <span>50.000 Р.</span>
    </div>)}
    {productArrows.map((left, index) => <div key={left} className="about-care-arrow glass-arrows-scaled" style={{ left: `${left}em` }}>
      <GlassArrowButton plain direction="right" ariaLabel={`Подробнее о товаре ${index + 1}`} onClick={openShop} />
    </div>)}
    <dialog ref={dialog} aria-labelledby="about-shop-title" className="m-auto rounded-3xl p-8 text-center normal-case backdrop:bg-black/50">
      <h3 id="about-shop-title" className="text-2xl">Скоро! :)</h3>
      <form method="dialog" className="mt-4">
        <button className="interior-button interior-button-fixed button-feedback">Закрыть</button>
      </form>
    </dialog>
  </div>
}

export function AboutDesktop({ promotions }: { promotions: ReactNode }) {
  return <div className="about-desktop">
    <CatalogueIntro title="О центре" subtitle="Клиника" />
    <div className="about-desktop-team about-frame" role="img" aria-label="Команда клиники «Богиня»">
      <AboutArtwork artwork={teamArtwork} eager />
      <div className="about-team-fade" aria-hidden="true"><BlurLayers /></div>
    </div>
    <section className="about-desktop-section" aria-labelledby="about-equipment-heading">
      <h2 id="about-equipment-heading" className="sr-only">Оборудование клиники</h2>
      <SectionMarquee centered title="Технологии" subtitle="Препараты" />
      <AboutCarousel stacked items={equipment} label="Оборудование клиники" className="about-equipment about-frame"
        renderSlide={item => <EquipmentCard item={item} />} />
    </section>
    <section className="about-desktop-section">
      <SectionMarquee centered title="Безопасность" subtitle="Врачи" firstTitle="Запись" lastSubtitle="Форма" />
      <Education />
    </section>
    <section className="about-desktop-section" aria-label="Домашний уход">
      <SectionMarquee centered title="Уход" subtitle="Домашний" />
      <HomeCare />
    </section>
    <div className="about-desktop-section about-promotions">
      <SectionMarquee centered title="Акции" subtitle="Скидки" />
      {promotions}
    </div>
  </div>
}
