import { useState } from 'react'
import { CatalogueIntro } from '../../../shared/ui/PageHeading'
import { GlassArrows } from '../../../shared/ui/glass/GlassArrowButton'
import { ArrowLink } from '../../../shared/ui/ArrowLink'
import { useDesktop } from '../../../shared/hooks/useDesktop'
import wordmark from '../../../shared/assets/catalogue-wordmark.svg'
import type { CatalogueSlide } from '../catalogueSlides'
import defaultPair from '../assets/consultation-pair.webp'
import ribbon from '../assets/catalogue-ribbon.svg'
import './ServiceCatalogueHero.css'

function CatalogueCard({ slide, compactTitle, linkTitle }: {
  slide: CatalogueSlide
  compactTitle: boolean
  linkTitle: boolean
}) {
  const { title, photo, description = 'Индивидуальный подход к красоте и здоровью.', price, code, href, artwork } = slide

  const usePair = !artwork && (slide.pairedPortraits || !photo)

  return <div className="consultation-card relative">
    <div className="consultation-art pointer-events-none absolute inset-0 -z-10" aria-hidden="true">
      <img className="consultation-wordmark" src={wordmark} alt="" />
      <img className="consultation-ribbon" src={ribbon} alt="" />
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
    </div>
    <div className="consultation-copy flex flex-col justify-between uppercase">
      <div className="consultation-text" data-compact={compactTitle}>
        <h2>{linkTitle && href ? <a className="hover:underline" href={href}>{title}</a> : title}</h2>
        {code && <span className="consultation-code">{code}</span>}
        <p>{description}</p>
      </div>
      <div className="flex flex-col items-end">
        {price && <p className="consultation-price">{price}</p>}
        <ArrowLink className="max-[960px]:hover:opacity-80" href="#booking">Записаться</ArrowLink>
      </div>
    </div>
  </div>
}

type Props = { slides: readonly CatalogueSlide[]; mobileSlides: readonly CatalogueSlide[]; detail?: never; compactTitle?: never } |
  { slides?: never; mobileSlides?: never; detail: CatalogueSlide; compactTitle: boolean }

export function ServiceCatalogueHero({ detail, slides:wide, mobileSlides, compactTitle }: Props) {
  const desktop = useDesktop()
  const [slide, setSlide] = useState(0)
  const slides = detail ? [detail] : (desktop ? wide : mobileSlides)
  if (!slides.length) return <CatalogueIntro title="Услуги" />
  const index = slide % slides.length
  const active = detail ?? slides[index]
  const move = (step: number) => setSlide(current => (current % slides.length + step + slides.length) % slides.length)

  return <section className="service-catalogue" data-catalogue={!detail} aria-label="Услуги">
    {!detail && !desktop ? <CatalogueIntro title="Услуги" /> :
      <CatalogueIntro title={detail ? 'Услуга' : 'Услуги'} subtitle="Цены" description="Современные решения для вашей красоты" />}
    <div className="consultation-hero relative isolate" role="region" aria-label={detail ? 'Услуга' : 'Карусель услуг'}
      tabIndex={detail ? undefined : 0}
      onKeyDown={event => {
        if (detail || (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight')) return
        event.preventDefault()
        move(event.key === 'ArrowLeft' ? -1 : 1)
      }}>
      {!detail && <span className="sr-only" aria-live="polite">
        {index + 1} из {slides.length}. {active.title}
      </span>}
      <CatalogueCard key={active.artwork?.[0].image ?? active.photo ?? active.href} slide={active} linkTitle={!detail}
        compactTitle={compactTitle ?? (!desktop && index !== 0)} />
      {!detail && <div className="consultation-controls pointer-events-none absolute flex justify-between">
        <GlassArrows plain previousLabel="Предыдущий слайд" nextLabel="Следующий слайд" onMove={move} />
      </div>}
    </div>
  </section>
}
