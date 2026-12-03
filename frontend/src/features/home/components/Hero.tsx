import type { Contact } from '../../../../../shared/contacts.mjs'
import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import bookingDark from '../assets/booking-dark.svg'
import bookingLight from '../assets/booking-light.svg'
import clinicPhoto from '../assets/clinic-source.png'
import heroPhoto from '../assets/hero-photo.webp'
import logo from '../assets/logo-header.svg'
import mapBadge from '../assets/map-badge.svg'
import wordmark from '../assets/wordmark.svg'
import { useContacts } from '../../contacts'
import './Hero.css'

const navigation = ['Услуги', 'Специалисты', 'Цены', 'Акции', 'О центре', 'Отзывы', 'Контакты']

const sectionLinks: Record<string, string> = { 'Услуги': '#services', 'Специалисты': '#specialists', 'Акции': '#promotions', 'Отзывы': '#reviews', 'Контакты': '#contacts' }

function Arrow({ light = false }: { light?: boolean }) {
  return <img src={light ? bookingLight : bookingDark} alt="" width="24" height="24" className="shrink-0" />
}

// Figma's progressive backdrop blur changes from 0 to 40px across each fade.
// Independent increments combine in quadrature to keep the total radius at 40px.
function BlurLayers() {
  return Array.from({ length: 8 }, (_, index) => <span key={index} className="hero-blur-layer" style={{
    '--blur-radius': `${5 * Math.sqrt(2 * index + 1)}px`,
    '--blur-from': `${index * 12.5}%`, '--blur-to': `${(index + 1) * 12.5}%`,
  } as CSSProperties} />)
}

function Header({ hasContacts }: { hasContacts: boolean }) {
  const [menuOpen, setMenuOpen] = useState(false)

  return (
    <header className="hero-header relative z-20 flex items-center justify-between gap-4">
      <a href="#home" aria-label="Богиня — главная" className="shrink-0 rounded-sm focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white">
        <img src={logo} alt="Богиня" width="194" height="52" />
      </a>

      <button
        type="button"
        className="hero-menu-toggle rounded-full border border-white/60 px-5 py-2 text-sm font-medium"
        aria-expanded={menuOpen}
        aria-controls="home-navigation"
        onClick={() => setMenuOpen(!menuOpen)}
      >
        {menuOpen ? 'Закрыть' : 'Меню'}
      </button>

      <nav id="home-navigation" aria-label="Основная навигация" className={`hero-navigation ${menuOpen ? 'is-open' : ''}`}>
        <ul className="flex items-center gap-8">
          {navigation.filter(item => hasContacts || item !== 'Контакты').map((item, index) => (
            <li key={item}>
              {sectionLinks[item] ? (
                <a href={sectionLinks[item]} onClick={() => setMenuOpen(false)} className={`whitespace-nowrap text-lg leading-[26px] hover:text-white ${index === 0 ? 'underline underline-offset-4' : 'text-white/60'}`}>{item}</a>
              ) : (
              <button type="button" disabled title="Раздел ещё не реализован" className={`whitespace-nowrap text-lg font-normal leading-[26px] ${index === 0 ? 'underline underline-offset-4' : 'text-white/60'}`}>
                {item}
              </button>
              )}
            </li>
          ))}
        </ul>
      </nav>

      <a href="#booking" className="hero-header-booking min-[960px]:w-[198px] flex h-14 shrink-0 items-center justify-center gap-4 rounded-full bg-white px-8 text-base font-semibold leading-5 tracking-[0.2px] text-[#1f1f1f]">
        Записаться
        <Arrow />
      </a>
    </header>
  )
}

function ClinicContacts({ clinics }: { clinics: Contact[] }) {
  const list = useRef<HTMLElement>(null)
  const [widths, setWidths] = useState<Map<string, number>>(() => new Map())

  useLayoutEffect(() => {
    const cards = Array.from(list.current!.querySelectorAll<HTMLElement>('[data-contact-id]'))
    function measure() {
      const measured = new Map(cards.map(card => [card.dataset.contactId!, card.getBoundingClientRect().width]))
      setWidths(previous => previous.size === measured.size &&
        Array.from(measured).every(([id, width]) => previous.get(id) === width) ? previous : measured)
    }
    measure()
    const observer = new ResizeObserver(measure)
    cards.forEach(card => observer.observe(card, { box: 'border-box' }))
    return () => observer.disconnect()
  }, [clinics])

  const ordered = clinics.toSorted((a, b) => (widths.get(b.id) ?? 0) - (widths.get(a.id) ?? 0))
  return (
    <address ref={list} id="contacts" tabIndex={-1} aria-label="Адреса и телефоны клиник" className="flex min-h-[240px] min-w-0 flex-col items-start justify-end gap-3 not-italic">
      {ordered.map((clinic) => (
        <div key={clinic.id} data-contact-id={clinic.id} className="hero-clinic relative flex max-w-full items-center gap-4 rounded-full py-1 pl-1 pr-8">
          <span aria-hidden="true" className="flex shrink-0 -space-x-8">
            <span className="hero-clinic-photo relative size-16 overflow-hidden rounded-full bg-white"><img src={clinicPhoto} alt="" width="83" height="113" /></span>
            <img src={mapBadge} alt="" width="64" height="64" className="relative size-16" />
          </span>
          <span className="flex min-w-0 flex-col gap-1">
            <a href={clinic.mapUrl} target="_blank" rel="noopener noreferrer" className="wrap-anywhere text-base leading-6 hover:underline after:absolute after:inset-0 after:rounded-full">{clinic.address}</a>
            <a href={'tel:' + clinic.phone.replace(/[^+\d]/g, '')} className="relative z-10 w-fit text-sm leading-5 text-white/60 hover:underline">{clinic.phone}</a>
          </span>
        </div>
      ))}
    </address>
  )
}

export function Hero() {
  const clinics = useContacts()

  return (
    <section id="home" aria-labelledby="home-heading" className="hero relative isolate flex flex-col overflow-hidden text-white">
      <h1 id="home-heading" className="sr-only">Богиня — центр косметологии</h1>

      <div aria-hidden="true" className="hero-art pointer-events-none absolute inset-0 -z-10 overflow-hidden">
        <div className="hero-wordmark absolute" style={{ backgroundImage: `url(${wordmark})` }} />
        <img src={heroPhoto} alt="" width="1672" height="941" fetchPriority="high" className="hero-photo absolute" />
        <div className="hero-top-shade absolute inset-x-0 top-0"><BlurLayers /></div>
        <div className="hero-bottom-shade absolute inset-x-0 bottom-0"><BlurLayers /></div>
      </div>

      <Header hasContacts={clinics.length > 0} />

      <div className="hero-content mt-auto flex justify-between gap-8">
        {clinics.length > 0 && <ClinicContacts clinics={clinics} />}

        <div className="hero-summary ml-auto flex flex-col items-end justify-end gap-8">
          <p className="max-w-[450px] text-right text-lg font-normal leading-[26px]">
            Комплексный подход: инъекционная и аппаратная косметология,
            трихология, реабилитация после пластики и ИИ диагностика.
          </p>
          <div className="hero-actions flex gap-2">
            <a href="#works" className="flex h-14 w-[210px] items-center justify-center rounded-full border border-white px-8 text-base font-semibold leading-5 tracking-[0.2px] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white">
              Смотреть работы
            </a>
            <a href="#booking" className="min-[960px]:w-[204px] flex h-14 items-center justify-between gap-6 rounded-full bg-white py-0.5 pl-8 pr-0.5 text-base font-semibold leading-5 tracking-[0.2px] text-[#1f1f1f]">
              Записаться
              <span className="flex size-[52px] items-center justify-center rounded-full bg-[#1f1f1f]"><Arrow light /></span>
            </a>
          </div>
        </div>
      </div>
    </section>
  )
}
