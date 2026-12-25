import { bookingLink } from '../../booking'
import { useLayoutEffect, useRef, useState, type ReactElement, type ReactNode } from 'react'
import { CatalogueIntro } from '../../../shared/ui/PageHeading'
import { GlassArrows } from '../../../shared/ui/glass/GlassArrowButton'
import { ArrowLink } from '../../../shared/ui/ArrowLink'
import { useDesktop } from '../../../shared/hooks/useDesktop'
import { BlurLayers } from '../../../shared/ui/BlurLayers'
import wordmark from '../../../shared/assets/catalogue-wordmark.svg'
import type { CatalogueSlide } from '../catalogueSlides'
import ribbon from '../assets/catalogue-ribbon.svg'
import './ServiceCatalogueHero.css'

function inDialog(target: EventTarget) {
  return target instanceof Element && !!target.closest('dialog')
}

type HeroSlide = CatalogueSlide & { media?: ReactElement | null; reviews?: ReactNode }

// Unlike backdrop blur, a Figma layer blur must soften only this asset.
// Cross-fade filtered copies of the same decoded image along its local axis.
function ArtworkLayers({ soften, children }: { soften?: boolean; children: ReactElement }) {
  if (!soften) return children
  return <>
    <span className="art-sharp">{children}</span>
    <span className="art-medium">{children}</span>
    <span className="art-soft">{children}</span>
  </>
}

function CatalogueCard({ slide, catalogue, mobile }: {
  mobile: boolean
  slide: HeroSlide
  catalogue: boolean
}) {
  const { id, title, photo, price, code, artwork } = slide
  const description = catalogue && slide.description

  const usePair = !artwork && slide.pairedPortraits && photo

  return <div className="consultation-card relative" data-slide-id={id} data-illustrated={!!artwork || undefined}
    data-no-photo={(catalogue ? !photo && !artwork : slide.media === null) || undefined}>
    <div className="consultation-art pointer-events-none absolute inset-0 -z-10" aria-hidden={catalogue}>
      {!mobile && <>
        <img className="consultation-wordmark" src={wordmark} alt="" />
        <div className="consultation-ribbon">
          <ArtworkLayers soften={!!artwork}><img src={ribbon} alt="" /></ArtworkLayers>
        </div>
      </>}
      <div className="consultation-portraits">
        {!catalogue ? <div className="service-hero-photo">{slide.media}</div> : usePair ? <>
          <div className="consultation-doctor"><img src={photo} alt="" fetchPriority="high" /></div>
          <div className="consultation-client"><img src={photo} alt="" /></div>
          <div className="consultation-client consultation-client-blur">
            <div className="consultation-client-crop"><img src={photo} alt="" /></div>
          </div>
        </> : artwork ? artwork.map(({ image, frame: [x, y, width, height], crop, mirror, rotation, softEdge }) =>
          <div className="consultation-illustration" key={image} data-soft-edge={softEdge} style={{
            left: mobile ? `calc(50% - ${width / 2}em)` : `${x}em`,
            top: mobile ? `calc(50% - ${height / 2}em)` : `${y}em`,
            width: `${width}em`, height: `${height}em`,
            scale: mirror ? '-1 1' : undefined,
          }}>
            <ArtworkLayers soften={softEdge}>
              <img src={image} alt="" fetchPriority="high" style={crop ? {
                left: `${crop[0]}%`, top: `${crop[1]}%`, width: `${crop[2]}%`, height: `${crop[3]}%`,
                rotate: rotation ? `${rotation}deg` : undefined, transformOrigin: 'top left',
              } : undefined} />
            </ArtworkLayers>
          </div>
        ) : photo && <div className="service-hero-photo">
          <img src={photo} alt="" fetchPriority="high" />
        </div>}
      </div>
      {(mobile || artwork) && <div className="consultation-fade"><BlurLayers smooth={!catalogue || !!artwork} /></div>}
    </div>
    <div className="consultation-copy flex flex-col justify-between uppercase">
      <div className="consultation-text" data-compact={mobile && title.length > 30}>
        <h2>{title}</h2>
        {code && <span className="consultation-code">{code}</span>}
        {description && <p>{description}</p>}
        {slide.reviews}
      </div>
      <div className="flex flex-col items-end">
        {price && <p className="consultation-price">{price}</p>}
        <ArrowLink className="consultation-book" href={bookingLink()}>Записаться</ArrowLink>
      </div>
    </div>
  </div>
}

export function ServiceCatalogueHero({ slides }: { slides: readonly CatalogueSlide[] }) {
  const desktop = useDesktop()
  const [slide, setSlide] = useState(0)
  if (!slides.length) return <CatalogueIntro title="Услуги" />
  const active = slides[slide % slides.length]
  return <ServiceHeroSlider
    active={active}
    mobile={!desktop}
    position={{ current: slide % slides.length + 1, total: slides.length }}
    onMove={slides.length > 1 ? step => setSlide(current => (current + step + slides.length) % slides.length) : undefined}
  />
}

type SliderProps =
  | { active: CatalogueSlide; mobile: boolean; position: { current: number; total: number }; onMove?: (step: number) => void }
  | { active: HeroSlide & { media: ReactElement | null }; mobile: true; position?: never; onMove?: (step: number) => void }

export function ServiceHeroSlider({ active, mobile, position, onMove }: SliderProps) {
  const touch = useRef<{ x: number; y: number } | null>(null)
  const catalogue = !!position
  const region = useRef<HTMLDivElement>(null)
  const restoreBooking = useRef(false)
  useLayoutEffect(() => {
    // The animation replaces the card, including a focused booking link.
    if (!restoreBooking.current) return
    restoreBooking.current = false
    region.current?.querySelector<HTMLAnchorElement>('.consultation-book')?.focus({ preventScroll: true })
  }, [active.id])

  return <section className="service-catalogue" data-catalogue={catalogue} aria-label="Услуги">
    <CatalogueIntro title="Услуги" subtitle="Цены" description="Современные решения для вашей красоты" />
    <div ref={region} className="consultation-hero relative isolate" role="region" aria-label={catalogue ? 'Карусель услуг' : 'Услуга'}
      tabIndex={onMove ? 0 : undefined}
      onTouchStart={onMove ? event => {
        const point = event.touches[0]
        touch.current = !inDialog(event.target) && event.touches.length === 1 ? { x: point.clientX, y: point.clientY } : null
      } : undefined}
      onTouchCancel={() => { touch.current = null }}
      onTouchEnd={onMove ? event => {
        const start = touch.current
        touch.current = null
        if (!start || inDialog(event.target)) return
        const point = event.changedTouches[0]
        const dx = point.clientX - start.x
        const dy = point.clientY - start.y
        if (Math.abs(dx) > Math.max(48, Math.abs(dy))) onMove(dx < 0 ? 1 : -1)
      } : undefined}
      onKeyDown={event => {
        if (!onMove || inDialog(event.target) || (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight')) return
        event.preventDefault()
        restoreBooking.current = catalogue && event.target instanceof Element && !!event.target.closest('.consultation-book')
        onMove(event.key === 'ArrowLeft' ? -1 : 1)
      }}>
      {position && <span className="sr-only" aria-live="polite">
        {position.current} из {position.total}. {active.title}
      </span>}
      <CatalogueCard key={active.id} slide={active} catalogue={catalogue}
        mobile={mobile} />
      {onMove && <div className="consultation-controls pointer-events-none absolute flex justify-between">
        <GlassArrows plain previousLabel={catalogue ? 'Предыдущий слайд' : 'Предыдущая услуга'}
          nextLabel={catalogue ? 'Следующий слайд' : 'Следующая услуга'} onMove={onMove} />
      </div>}
    </div>
  </section>
}
