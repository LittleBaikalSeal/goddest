import { InteriorLink } from '../../../shared/ui/InteriorLink'
import { ArrowLink } from '../../../shared/ui/ArrowLink'
import { BlurLayers } from '../../../shared/ui/BlurLayers'
import type { ReactNode } from 'react'
import { useDesktop } from '../../../shared/hooks/useDesktop'
import { useServices } from '../../services'
import bookingLight from '../../../shared/assets/booking-light.svg'
import glowLeft from '../assets/glow-left.svg'
import glowRight from '../assets/glow-right.svg'
import heroPhoto from '../assets/hero-photo.webp'
import mobileWordmark from '../../../shared/assets/wordmark-mobile.svg'
import wordmark from '../assets/wordmark.svg'
import './Hero.css'

export function Hero({ header }: { header: ReactNode }) {
  const desktop = useDesktop()
  const services = useServices()
  const rehabilitation = services.find(service =>
    [service.title, service.cardTitle].some(title => title.trim().toLowerCase() === 'реабилитация после пластики'),
  )

  function direction(slug: string | undefined, children: ReactNode, label?: string) {
    if (!desktop) return children
    const href = services.some(service => service.slug === slug) ? `/services/${slug}` : '/services'
    return <a href={href} aria-label={label} className="transition-colors hover:text-white focus-visible:text-white">{children}</a>
  }

  const leftDirections = (
    <ul className="hero-directions hero-directions--left flex flex-col items-end text-white/60">
      <li>{direction('skin-diagnostics', 'ИИ диагностика')}</li>
      <li>
        {direction('injections', 'инъекционная', 'Инъекционная косметология')} и{' '}
        {direction('hardware', <>аппаратная <br />косметология</>)}
      </li>
    </ul>
  )
  const rightDirections = (
    <ul className="hero-directions hero-directions--right flex flex-col items-start text-white/60">
      <li>{direction(rehabilitation?.slug, <>реабилитация <br />после пластики</>)}</li>
      <li>{direction('trichology', 'трихология')}</li>
    </ul>
  )

  return (
    <section id="home" aria-labelledby="home-heading" className="hero relative isolate flex flex-col overflow-hidden text-white">
      <div aria-hidden="true" className="hero-art pointer-events-none absolute inset-0 -z-10 overflow-hidden">
        <div className="hero-wordmark absolute" style={{ backgroundImage: `url(${desktop ? wordmark : mobileWordmark})` }} />
        <img src={heroPhoto} alt="" width="1672" height="941" fetchPriority="high" className="hero-photo absolute" />
        <img src={glowRight} alt="" className="hero-glow hero-glow--right absolute" />
        <img src={glowLeft} alt="" className="hero-glow hero-glow--left absolute" />
        <div className="hero-top-shade absolute inset-x-0 top-0"><BlurLayers /></div>
        <div className="hero-bottom-shade absolute inset-x-0 bottom-0"><BlurLayers equalVariance={!desktop} /></div>
      </div>

      {header}
      {!desktop && (
        <div className="hero-ticker uppercase">
          {[false, true].map(copy => (
            <div key={String(copy)} aria-hidden={copy}>
              {leftDirections}
              {rightDirections}
            </div>
          ))}
        </div>
      )}

      <div className="hero-content mt-auto flex items-start justify-between gap-8">
        <div className="hero-lead flex items-start">
          <div className="hero-lead-column flex flex-col items-end justify-between text-right uppercase">
            <h1 id="home-heading" className="hero-title font-normal">
              Биохакинг<br />нового{desktop ? <br /> : ' '}уровня
            </h1>
            {desktop && leftDirections}
          </div>
          <a href="/legal" className="hero-license inline-flex shrink-0 items-center gap-4 py-4 text-base font-semibold leading-5 tracking-[0.2px] uppercase text-white transition-opacity hover:opacity-80 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white">
            <span>Лицензия</span>
            <img src={bookingLight} alt="" width="24" height="24" className="shrink-0" />
          </a>
        </div>

        <div className="hero-summary flex flex-col items-start justify-between uppercase">
          {desktop && rightDirections}
          <div className="hero-actions flex gap-2">
            <InteriorLink href="/works" className="interior-button-fixed shrink-0 transition-colors hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white">
              Смотреть работы
            </InteriorLink>
            <ArrowLink href="#booking" light className="shrink-0 transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white">Записаться</ArrowLink>
          </div>
        </div>
      </div>
    </section>
  )
}
