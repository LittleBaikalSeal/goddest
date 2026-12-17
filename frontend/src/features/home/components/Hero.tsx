import type { CSSProperties, ReactNode } from 'react'
import { useDesktop } from '../../../shared/hooks/useDesktop'
import bookingDark from '../../../shared/assets/booking-arrow.svg'
import bookingLight from '../../../shared/assets/booking-light.svg'
import glowLeft from '../assets/glow-left.svg'
import glowRight from '../assets/glow-right.svg'
import heroPhoto from '../assets/hero-photo.webp'
import wordmark from '../assets/wordmark.svg'
import './Hero.css'

function Arrow({ light = false }: { light?: boolean }) {
  return <img src={light ? bookingLight : bookingDark} alt="" width="24" height="24" className="shrink-0" />
}

// Figma's progressive backdrop blur changes from 0 to 40px across each fade.
// Add the difference of squared radii so the combined blur increases linearly.
function BlurLayers({ equalVariance = false }: { equalVariance?: boolean }) {
  return Array.from({ length: 8 }, (_, index) => <span key={index} className="hero-blur-layer" style={{
    '--blur-radius': `${5 * Math.sqrt(equalVariance ? 8 : 2 * index + 1)}px`,
    '--blur-from': `${index * 12.5}%`, '--blur-to': `${(index + 1) * 12.5}%`,
  } as CSSProperties} />)
}

export function Hero({ header }: { header: ReactNode }) {
  const desktop = useDesktop()
  return (
    <section id="home" aria-labelledby="home-heading" className="hero relative isolate flex flex-col overflow-hidden text-white">
      <div aria-hidden="true" className="hero-art pointer-events-none absolute inset-0 -z-10 overflow-hidden">
        <div className="hero-wordmark absolute" style={{ backgroundImage: `url(${wordmark})` }} />
        <img src={heroPhoto} alt="" width="1672" height="941" fetchPriority="high" className="hero-photo absolute" />
        <img src={glowRight} alt="" className="hero-glow hero-glow--right absolute" />
        <img src={glowLeft} alt="" className="hero-glow hero-glow--left absolute" />
        <div className="hero-top-shade absolute inset-x-0 top-0"><BlurLayers /></div>
        <div className="hero-bottom-shade absolute inset-x-0 bottom-0"><BlurLayers equalVariance={!desktop} /></div>
      </div>

      {header}

      <div className="hero-content mt-auto flex items-start justify-between gap-8">
        <div className="hero-lead flex items-start">
          <div className="hero-lead-column flex flex-col items-end justify-between text-right uppercase">
            <h1 id="home-heading" className="hero-title font-normal">
              Биохакинг<br />нового<br />уровня
            </h1>
            <ul className="hero-directions hero-directions--left flex flex-col items-end text-white/60">
              <li>ИИ диагностика</li>
              <li>инъекционная и аппаратная<br />косметология</li>
            </ul>
          </div>
          <a href="/legal" className="hero-license inline-flex shrink-0 items-center gap-4 py-4 text-base font-semibold leading-5 tracking-[0.2px] uppercase text-white transition-opacity hover:opacity-80 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white">
            <span>Лицензия</span>
            <Arrow light />
          </a>
        </div>

        <div className="hero-summary flex flex-col items-start justify-between uppercase">
          <ul className="hero-directions hero-directions--right flex flex-col items-start text-white/60">
            <li>реабилитация<br />после пластики</li>
            <li>трихология</li>
          </ul>
          <div className="hero-actions flex gap-2">
            <a href="/works" className="flex h-14 shrink-0 items-center justify-center rounded-full border border-white px-8 text-base font-semibold leading-5 tracking-[0.2px] uppercase transition-colors hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white">
              Смотреть работы
            </a>
            <a href="#booking" className="flex shrink-0 h-14 items-center justify-between gap-6 rounded-full bg-white py-0.5 pl-8 pr-0.5 text-base font-semibold leading-5 tracking-[0.2px] uppercase text-primary-dark transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white">
              Записаться
              <span className="flex size-[52px] shrink-0 items-center justify-center rounded-full bg-primary-dark"><Arrow light /></span>
            </a>
          </div>
        </div>
      </div>
    </section>
  )
}
