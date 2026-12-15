import { useState } from 'react'
import { CatalogueIntro } from '../../../shared/ui/PageHeading'
import { GlassIconButton } from '../../../shared/ui/glass/GlassIconButton'
import previous from '../../../shared/assets/arrow-left.svg'
import next from '../../../shared/assets/arrow-right.svg'
import arrow from '../../../shared/assets/booking-arrow.svg'
import { consultations, consultationSlugs, consultationCode } from '../../prices'
import pair from '../assets/consultation-pair.webp'
import ribbon from '../assets/catalogue-ribbon.svg'
import wordmark from '../../../shared/assets/catalogue-wordmark.svg'
import './ServiceCatalogueHero.css'

export function ServiceCatalogueHero({ selected }: { selected?: number }) {
  const [slide, setIndex] = useState(0)
  const index = selected ?? slide
  const heading = index === 0 ? 'Интегративная консультация' : consultations[index][0]
  const [, price, code = consultationCode] = consultations[index]
  const move = (step: number) => setIndex(current => (current + step + consultations.length) % consultations.length)

  return <section className="service-catalogue" aria-label="Услуги">
    {selected === undefined ? <CatalogueIntro title="Услуги" />
      : <CatalogueIntro title="Услуга" subtitle="Цены" description="Современные решения для вашей красоты" />}
    <div className="consultation-hero relative isolate" role="region" aria-label="Консультации"
      onKeyDown={event => {
        if (selected !== undefined) return
        if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
          event.preventDefault()
          move(event.key === 'ArrowLeft' ? -1 : 1)
        }
      }}>
      <div className="consultation-art pointer-events-none absolute inset-0 -z-10" aria-hidden="true">
        <img className="consultation-wordmark" src={wordmark} alt="" />
        <img className="consultation-ribbon" src={ribbon} alt="" />
        <div className="consultation-portraits">
          <div className="consultation-doctor"><img src={pair} alt="" fetchPriority="high" /></div>
          <div className="consultation-client"><img src={pair} alt="" /></div>
        </div>
      </div>
      <div className="consultation-copy flex flex-col justify-between uppercase" aria-live="polite">
        <div key={index} className="consultation-text" data-detail={index !== 0}>
          <h2>{selected === undefined
            ? <a className="hover:underline" href={`/services/${consultationSlugs[index]}`}>{heading}</a>
            : heading}</h2>
          <p>Индивидуальный подход к красоте и здоровью.</p>
          <span>{code}</span>
        </div>
        <div className="flex flex-col items-end">
          {price && <p className="consultation-price">{price}</p>}
          <a className="flex items-center rounded-full bg-[#1f1f1f] font-semibold text-white hover:opacity-80" href="#booking">
            Записаться <span className="grid aspect-square h-full place-items-center rounded-full bg-white"><img src={arrow} width="24" height="24" alt="" /></span>
          </a>
        </div>
      </div>
      {selected === undefined && <div className="consultation-controls pointer-events-none absolute flex justify-between">
        <GlassIconButton ariaLabel="Предыдущая консультация" onClick={() => move(-1)}><img src={previous} alt="" /></GlassIconButton>
        <GlassIconButton ariaLabel="Следующая консультация" onClick={() => move(1)}><img src={next} alt="" /></GlassIconButton>
      </div>}
    </div>
  </section>
}
