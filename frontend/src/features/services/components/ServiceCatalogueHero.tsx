import { useRef, useState } from 'react'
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

function CatalogueCard({ slide, compactTitle, linkTitle, mobile }: {
  mobile: boolean
  slide: CatalogueSlide
  compactTitle: boolean
  linkTitle: boolean
}) {
  const { title, photo, description = 'Индивидуальный подход к красоте и здоровью.', price, code, href } = slide
  const artwork = mobile ? undefined : slide.artwork

  const usePair = !artwork && (slide.pairedPortraits || !photo)

  return <div className="consultation-card relative">
    <div className="consultation-art pointer-events-none absolute inset-0 -z-10" aria-hidden="true">
      {!mobile && <>
        <img className="consultation-wordmark" src={wordmark} alt="" />
        <img className="consultation-ribbon" src={ribbon} alt="" />
      </>}
      <div className="consultation-portraits">
        {usePair ? <>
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
            <img src={image} alt="" fetchPriority={linkTitle ? 'auto' : 'high'} style={crop ? {
              left: `${crop[0]}%`, top: `${crop[1]}%`, width: `${crop[2]}%`, height: `${crop[3]}%`,
              rotate: rotation ? `${rotation}deg` : undefined, transformOrigin: 'top left',
            } : undefined} />
          </div>
        ) : <div className="service-hero-photo">
          <img src={photo} alt="" fetchPriority="high" />
        </div>}
      </div>
      {mobile && <div className="consultation-fade"><BlurLayers /></div>}
    </div>
    <div className="consultation-copy flex flex-col justify-between uppercase">
      <div className="consultation-text" data-compact={compactTitle}>
        <h2>{linkTitle && href ? <a className="hover:underline" href={href}>{title}</a> : title}</h2>
        {code && <span className="consultation-code">{code}</span>}
        <p>{description}</p>
      </div>
      <div className="flex flex-col items-end">
        {price && <p className="consultation-price">{price}</p>}
        <ArrowLink className="hover:opacity-80" href="#booking">Записаться</ArrowLink>
      </div>
    </div>
  </div>
}

type Props = { slides: readonly CatalogueSlide[]; mobileSlides: readonly CatalogueSlide[]; detail?: never; compactTitle?: never; onNavigate?: never } |
  { slides?: never; mobileSlides?: never; detail: CatalogueSlide; compactTitle: boolean; onNavigate?: (step: number) => void }

export function ServiceCatalogueHero({ detail, slides:wide, mobileSlides, compactTitle, onNavigate }: Props) {
  const desktop = useDesktop()
  const mobile = !desktop
  const interactive = !detail || (mobile && !!onNavigate)
  const touch = useRef<{ x: number; y: number } | null>(null)
  const [slide, setSlide] = useState(0)
  const slides = detail ? [detail] : (desktop ? wide : mobileSlides)
  if (!slides.length) return <CatalogueIntro title="Услуги" />
  const start = mobile && !detail ? Math.max(0, slides.findIndex(item => item.href === '/services/integrative')) : 0
  const active = detail ?? slides[(start + slide) % slides.length]
  function move(step: number) {
    if (detail) onNavigate?.(step)
    else setSlide(current => (current + step + slides.length) % slides.length)
  }

  return <section className="service-catalogue" data-catalogue={!detail} aria-label="Услуги">
    <CatalogueIntro title={detail && desktop ? 'Услуга' : 'Услуги'} subtitle="Цены" description="Современные решения для вашей красоты" />
    <div className="consultation-hero relative isolate" role="region" aria-label={detail ? 'Услуга' : 'Карусель услуг'}
      tabIndex={interactive ? 0 : undefined}
      onTouchStart={mobile && interactive ? event => {
        const point = event.touches[0]
        touch.current = event.touches.length === 1 ? { x: point.clientX, y: point.clientY } : null
      } : undefined}
      onTouchEnd={mobile && interactive ? event => {
        if (!touch.current) return
        const point = event.changedTouches[0]
        const dx = point.clientX - touch.current.x
        const dy = point.clientY - touch.current.y
        touch.current = null
        if (Math.abs(dx) > Math.max(48, Math.abs(dy))) move(dx < 0 ? 1 : -1)
      } : undefined}
      onKeyDown={event => {
        if (!interactive || (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight')) return
        event.preventDefault()
        move(event.key === 'ArrowLeft' ? -1 : 1)
      }}>
      {!detail && <span className="sr-only" aria-live="polite">
        {slide % slides.length + 1} из {slides.length}. {active.title}
      </span>}
      <CatalogueCard key={active.artwork?.[0].image ?? active.photo ?? active.href} slide={active} linkTitle={!detail}
        mobile={mobile} compactTitle={mobile ? active.title.length > 30 : !!compactTitle} />
      {interactive && <div className="consultation-controls pointer-events-none absolute flex justify-between">
        <GlassArrows plain previousLabel={detail ? 'Предыдущая услуга' : 'Предыдущий слайд'}
          nextLabel={detail ? 'Следующая услуга' : 'Следующий слайд'} onMove={move} />
      </div>}
    </div>
  </section>
}
