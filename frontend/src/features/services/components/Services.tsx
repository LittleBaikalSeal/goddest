import { useCarouselDrag } from '../../../shared/hooks/useCarouselDrag'
import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { SectionActions } from '../../../shared/ui/SectionActions'
import { SectionMarquee } from '../../../shared/ui/SectionMarquee'
import { GlassIconButton } from '../../../shared/ui/glass/GlassIconButton'
import previous from '../../../shared/assets/arrow-left.svg'
import next from '../../../shared/assets/arrow-right.svg'
import { SearchField } from '../../../shared/ui/SearchField'
import { categories, consultations } from '../data'
import { serviceDetails } from '../detailData'
import { servicePose, serviceScroll, serviceScrollDistance, serviceProgress } from '../serviceMotion'
import { drawServiceBackdrop } from './drawServiceBackdrop'
import './Services.css'

export function Services() {
  const [category, setCategory] = useState(categories[0])
  const [query, setQuery] = useState('')
  const search = query.trim().toLocaleLowerCase('ru')
  const catalog = search ? [
    ...consultations,
    ...Object.values(serviceDetails).filter(detail => !consultations.some(item => item.title === detail.title))
      .map(detail => ({ ...detail, description: '' })),
  ] : consultations
  const cards = category === categories[0] ? catalog.filter(service =>
    [service.title, service.description, category].join(' ').toLocaleLowerCase('ru').includes(search)) : []
  return (
    <section id="services" aria-labelledby="services-heading" className="services pb-16 md:pb-32">
      <h2 id="services-heading" className="sr-only">Услуги</h2>
      <SectionMarquee title="Услуги" subtitle="Инфо" />
      <div className="services-tools">
        <div role="group" aria-label="Категории услуг" className="services-categories">
          {categories.map(label => (
            <button key={label} type="button" aria-pressed={label === category}
              onClick={() => setCategory(label)}>{label}</button>
          ))}
        </div>
        <SearchField label="Найти услугу" value={query} onChange={setQuery} />
      </div>
      {cards.length ? <ServiceCarousel key={category + query} cards={cards} /> : <p role="status" className="my-20 text-center">{query ? 'По вашему запросу услуг не найдено' : 'Карточки этой категории пока не добавлены'}</p>}
    </section>
  )
}

function ServiceCarousel({ cards }: { cards: typeof consultations }) {
  const scrollSection = useRef<HTMLDivElement>(null)
  const [progress, setProgress] = useState(0)
  const expanded = progress === 1
  const interactive = expanded
  const face = useRef<HTMLDivElement>(null)
  const row = cards
  const count = row.length
  const { fold, rockingTime } = serviceScroll(progress)
  const origin = row.indexOf(cards[0])
  const [visibleSides, setVisibleSides] = useState(4)
  const { deck, position, align, gestures } = useCarouselDrag(interactive ? count : 0, width => {
    const stride = (face.current?.offsetWidth || 1) * 548 / 532
    return -stride / width
  }, {
    duration: 480,
    easing: t => t * t * (3 - 2 * t),
  })
  const center = Math.round(position)
  const wrap = (index: number) => ((index % count) + count) % count
  const selected = row[wrap(origin + center)]
  const sides = count === 1 ? 0 : Math.max(visibleSides, Math.ceil(count / 2) + 1)

  useLayoutEffect(() => {
    const stage = deck.current
    const card = face.current
    if (!stage || !card) return
    const measure = () => setVisibleSides(Math.ceil(stage.clientWidth / (2 * Math.max(1, card.offsetWidth))) + 2)
    const observer = new ResizeObserver(measure)
    observer.observe(stage)
    observer.observe(card)
    measure()
    return () => observer.disconnect()
  }, [deck])

  useLayoutEffect(() => {
    const section = scrollSection.current
    if (!section) return
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
    const sticky = section.firstElementChild as HTMLElement
    let frame = 0
    let previousTime = 0
    let needsMeasure = false

    function readProgress() {
      if (!section || reducedMotion.matches || count === 1) return 1
      const distance = section.offsetHeight - sticky.offsetHeight
      const pinTop = parseFloat(getComputedStyle(sticky).top) || 0
      return serviceProgress(section.getBoundingClientRect().top - pinTop, distance)
    }

    let current = readProgress()
    let target = current
    setProgress(current)

    function animate(now: number) {
      frame = 0
      if (needsMeasure) {
        target = readProgress()
        needsMeasure = false
      }
      if (current === target) return
      // Smooth wheel steps independently of the display refresh rate.
      const elapsed = Math.max(0, now - previousTime)
      previousTime = now
      current += (target - current) * (1 - Math.exp(-elapsed / 65))
      if (reducedMotion.matches || Math.abs(target - current) < 1 / serviceScrollDistance) current = target
      setProgress(current)
      if (current !== target) frame = requestAnimationFrame(animate)
    }

    function schedule() {
      needsMeasure = true
      if (frame) return
      previousTime = performance.now()
      frame = requestAnimationFrame(animate)
    }
    const observer = new ResizeObserver(schedule)
    observer.observe(section)
    observer.observe(document.body)
    window.addEventListener('scroll', schedule, { passive: true })
    window.addEventListener('resize', schedule)
    reducedMotion.addEventListener('change', schedule)
    return () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
      window.removeEventListener('scroll', schedule)
      window.removeEventListener('resize', schedule)
      reducedMotion.removeEventListener('change', schedule)
    }
  }, [count])

  return (
    <><div ref={scrollSection} className="services-scroll" data-single={count === 1} style={{ '--services-scroll-distance': `${serviceScrollDistance}px` } as CSSProperties}>
      <div className="services-sticky">
        <div ref={deck} className="services-deck" data-rocking="true" data-expanded={expanded || count === 1} style={{ '--fold': fold, '--rocking-time': `${-rockingTime}ms` } as CSSProperties} role="region" aria-label="Карусель услуг" tabIndex={0}
          onKeyDown={event => {
            if (interactive && count > 1 && (event.key === 'ArrowRight' || event.key === 'ArrowLeft')) {
              event.preventDefault()
              align(center + (event.key === 'ArrowRight' ? 1 : -1))
            }
          }}
          {...gestures}>
          <div className="services-ring" data-single={count === 1}>
            <div ref={face} className="services-rotor">
              {Array.from({ length: sides * 2 + 1 }, (_, i) => {
                const index = center + i - sides
                const anchor = position + (center - position) * Math.min(1, fold / .08)
                const offset = index - anchor
                const service = row[wrap(origin + index)]
                const nearestCopy = offset >= -count / 2 && offset < count / 2
                const [x, y, z, angle] = servicePose(offset, count, nearestCopy ? fold : 0)
                return (
                  <button type="button" className="service-card" key={index}
                    data-copy={!nearestCopy} tabIndex={interactive && index === center ? 0 : -1}
                    aria-hidden={!nearestCopy || undefined}
                    style={{
                      '--card-x': `${x}em`,
                      '--card-y': `${y}em`,
                      '--card-z': `${z}em`,
                      '--card-angle': `${angle}deg`,
                    } as CSSProperties}
                    aria-pressed={index === center} onClick={() => { if (interactive) align(index) }}>
                    <span className="service-photo"><img src={service.image} alt="" loading="lazy" /></span>
                    <span className="service-caption"><strong>{service.title}</strong><span>{service.description}</span></span>
                  </button>
                )
              })}
            </div>
          </div>
          {row.length > 1 && <div className="services-row-controls" inert={!interactive}>
            <GlassIconButton backgroundRef={deck} drawBackdrop={drawServiceBackdrop} ariaLabel="Предыдущая услуга" onClick={() => align(center - 1)}><img src={previous} alt="" /></GlassIconButton>
            <GlassIconButton backgroundRef={deck} drawBackdrop={drawServiceBackdrop} ariaLabel="Следующая услуга" onClick={() => align(center + 1)}><img src={next} alt="" /></GlassIconButton>
          </div>}
        </div>
      </div>
    </div>
    <div className="services-actions flex justify-center" aria-live="polite">
      <SectionActions title={selected.title} description={selected.description} detailsHref="/services" />
    </div></>
  )
}
