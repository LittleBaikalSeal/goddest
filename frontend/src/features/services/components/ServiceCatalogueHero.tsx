import { bookingLink } from '../../booking'
import { useRef, useState, type ReactElement, type ReactNode } from 'react'
import { CatalogueIntro } from '../../../shared/ui/PageHeading'
import { GlassArrows } from '../../../shared/ui/glass/GlassArrowButton'
import { ArrowLink } from '../../../shared/ui/ArrowLink'
import { useDesktop } from '../../../shared/hooks/useDesktop'
import { BlurLayers } from '../../../shared/ui/BlurLayers'
import wordmark from '../../../shared/assets/catalogue-wordmark.svg'
import type { CatalogueSlide } from '../catalogueSlides'
import defaultPair from '../assets/consultation-pair.webp'
import ribbon from '../assets/catalogue-ribbon.svg'
import './ServiceCatalogueHero.css'

function inDialog(target: EventTarget) {
  return target instanceof Element && !!target.closest('dialog')
}

type HeroSlide = CatalogueSlide & { media?: ReactElement | null; reviews?: ReactNode; oldPrice?: string }

function CatalogueCard({ slide, catalogue, mobile }: {
  mobile: boolean
  slide: HeroSlide
  catalogue: boolean
}) {
  const { title, photo, price, code, href } = slide
  const description = catalogue && (slide.description || 'Индивидуальный подход к красоте и здоровью.')
  const artwork = mobile ? undefined : slide.artwork

  const usePair = !artwork && (slide.pairedPortraits || !photo)

  return <div className="consultation-card relative" data-no-photo={slide.media === null || undefined}>
    <div className="consultation-art pointer-events-none absolute inset-0 -z-10" aria-hidden={catalogue}>
      {!mobile && <>
        <img className="consultation-wordmark" src={wordmark} alt="" />
        <img className="consultation-ribbon" src={ribbon} alt="" />
      </>}
      <div className="consultation-portraits">
        {!catalogue ? <div className="service-hero-photo">{slide.media}</div> : usePair ? <>
          <div className="consultation-doctor"><img src={photo || defaultPair} alt="" fetchPriority="high" /></div>
          <div className="consultation-client"><img src={photo || defaultPair} alt="" /></div>
          <div className="consultation-client consultation-client-blur">
            <div className="consultation-client-crop"><img src={photo || defaultPair} alt="" /></div>
          </div>
        </> : artwork ? artwork.map(({ image, frame: [x, y, width, height], crop, mirror, rotation }, index) =>
          <div className="consultation-illustration" key={index} style={{
            left: `${x}em`, top: `${y}em`, width: `${width}em`, height: `${height}em`,
            scale: mirror ? '-1 1' : undefined,
          }}>
            <img src={image} alt="" style={crop ? {
              left: `${crop[0]}%`, top: `${crop[1]}%`, width: `${crop[2]}%`, height: `${crop[3]}%`,
              rotate: rotation ? `${rotation}deg` : undefined, transformOrigin: 'top left',
            } : undefined} />
          </div>
        ) : <div className="service-hero-photo">
          <img src={photo} alt="" fetchPriority="high" />
        </div>}
      </div>
      {mobile && <div className="consultation-fade"><BlurLayers smooth={!catalogue} /></div>}
    </div>
    <div className="consultation-copy flex flex-col justify-between uppercase">
      <div className="consultation-text" data-compact={mobile && title.length > 30}>
        <h2>{catalogue && href ? <a className="hover:underline" href={href}>{title}</a> : title}</h2>
        {code && <span className="consultation-code">{code}</span>}
        {description && <p>{description}</p>}
        {slide.reviews}
      </div>
      <div className="flex flex-col items-end">
        {price && <p className="consultation-price">{price}{slide.oldPrice && <del>{slide.oldPrice}</del>}</p>}
        <ArrowLink className="consultation-book" href={bookingLink()}>Записаться</ArrowLink>
      </div>
    </div>
  </div>
}

export function ServiceCatalogueHero({ slides: wide, mobileSlides }: {
  slides: readonly CatalogueSlide[]
  mobileSlides: readonly CatalogueSlide[]
}) {
  const desktop = useDesktop()
  const [slide, setSlide] = useState(0)
  const slides = desktop ? wide : mobileSlides
  if (!slides.length) return <CatalogueIntro title="Услуги" />
  const start = desktop ? 0 : Math.max(0, slides.findIndex(item => item.href === '/services/integrative'))
  const active = slides[(start + slide) % slides.length]
  return <ServiceHeroSlider
    active={active}
    mobile={!desktop}
    position={{ current: slide % slides.length + 1, total: slides.length }}
    onMove={step => setSlide(current => (current + step + slides.length) % slides.length)}
  />
}

type SliderProps =
  | { active: CatalogueSlide; mobile: boolean; position: { current: number; total: number }; onMove: (step: number) => void }
  | { active: HeroSlide & { media: ReactElement | null }; mobile: true; position?: never; onMove?: (step: number) => void }

export function ServiceHeroSlider({ active, mobile, position, onMove }: SliderProps) {
  const touch = useRef<{ x: number; y: number } | null>(null)
  const catalogue = !!position

  return <section className="service-catalogue" data-catalogue={catalogue} aria-label="Услуги">
    <CatalogueIntro title="Услуги" subtitle="Цены" description="Современные решения для вашей красоты" />
    <div className="consultation-hero relative isolate" role="region" aria-label={catalogue ? 'Карусель услуг' : 'Услуга'}
      tabIndex={onMove ? 0 : undefined}
      onTouchStart={mobile && onMove ? event => {
        const point = event.touches[0]
        touch.current = !inDialog(event.target) && event.touches.length === 1 ? { x: point.clientX, y: point.clientY } : null
      } : undefined}
      onTouchCancel={() => { touch.current = null }}
      onTouchEnd={mobile && onMove ? event => {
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
        onMove(event.key === 'ArrowLeft' ? -1 : 1)
      }}>
      {position && <span className="sr-only" aria-live="polite">
        {position.current} из {position.total}. {active.title}
      </span>}
      <CatalogueCard key={active.artwork?.[0].image ?? active.photo ?? active.href} slide={active} catalogue={catalogue}
        mobile={mobile} />
      {onMove && <div className="consultation-controls pointer-events-none absolute flex justify-between">
        <GlassArrows plain previousLabel={catalogue ? 'Предыдущий слайд' : 'Предыдущая услуга'}
          nextLabel={catalogue ? 'Следующий слайд' : 'Следующая услуга'} onMove={onMove} />
      </div>}
    </div>
  </section>
}
