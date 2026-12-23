import { accountUrl } from '../account'
import account from './assets/account.svg'
import { useState } from 'react'
import { bookingLink } from '../../features/booking'
import { useHeaderScroll } from './useHeaderScroll'
import logo from './assets/logo-header.svg'
import interiorLogo from './assets/logo-header-interior.svg'
import { BlurLayers } from '../../shared/ui/BlurLayers'
import { ArrowIcon } from '../../shared/ui/ArrowLink'
import './Header.css'

const navigation = [
  ['Услуги', '/services'],
  ['Специалисты', '/specialists'],
  ['Работы', '/works'],
  ['Акции', '/promotions'],
  ['О центре', '/about'],
  ['Отзывы', '/reviews'],
  ['Контакты', '/contacts'],
]

export function Header({ interior = false, active, bookingHref = bookingLink() }: {
  interior?: boolean; active?: string; bookingHref?: string
}) {
  const [menuOpen, setMenuOpen] = useState(false)
  const [keyboardFocus, setKeyboardFocus] = useState(false)
  const { desktop, position } = useHeaderScroll()
  const floating = position !== 'top' && (position !== 'leaving' || menuOpen || keyboardFocus)
  const dark = interior || floating

  return (
    <header
      data-scroll={position === 'leaving' ? 'hidden' : position}
      data-floating={floating}
      onFocus={event => setKeyboardFocus(event.target.matches(':focus-visible'))}
      onBlur={() => setKeyboardFocus(false)}
      className={`hero-header relative z-20 flex items-center justify-between gap-4 ${interior ? "hero-header--interior" : ""}`}
    >
      <a href="/" aria-label="Богиня — главная" className="shrink-0 rounded-sm focus-visible:outline-2 focus-visible:outline-offset-4">
        <img src={dark ? interiorLogo : logo} alt="Богиня" width="194" height="52" />
      </a>

      <button
        type="button"
        aria-label={menuOpen ? "Закрыть меню" : "Меню"}
        className="hero-menu-toggle button-feedback rounded-full border border-white/60 px-5 py-2 text-sm font-medium"
        aria-expanded={menuOpen}
        aria-controls="home-navigation"
        onClick={() => setMenuOpen(!menuOpen)}
      >
        {menuOpen ? 'Закрыть' : 'Меню'}
      </button>

      <nav id="home-navigation" aria-label="Основная навигация" className={`hero-navigation ${menuOpen ? 'is-open' : ''}`}>
        <ul className="flex items-center gap-8">
          {navigation.map(([item, href]) => (
            <li key={item}>
              <a href={href} onClick={() => setMenuOpen(false)} aria-current={active === item && window.location.pathname === href ? 'page' : undefined}
                className={`whitespace-nowrap text-lg leading-[26px] uppercase hero-nav-link ${item === active ? 'underline underline-offset-4' : 'opacity-60'}`}>{item}</a>
            </li>
          ))}
        </ul>
      </nav>

      <div className="hero-header-actions flex shrink-0 items-center gap-2">
        <a href={bookingHref} className={`hero-header-booking button-feedback ${dark ? 'button-feedback-dark' : ''} flex h-14 shrink-0 items-center justify-center gap-4 rounded-full bg-white px-8 text-base font-semibold leading-5 tracking-[0.2px] uppercase text-primary-dark`}>
          Записаться
          <ArrowIcon light={dark} />
        </a>
        <a href={accountUrl} role="link" aria-disabled={!accountUrl}
          aria-label="Личный кабинет" title={accountUrl ? 'Личный кабинет' : 'Личный кабинет пока недоступен'}
          className="hero-account rounded-full aria-disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-4">
          <img src={account} alt="" width="56" height="56" />
        </a>
      </div>
      {desktop && <div className="hero-header-fade" aria-hidden="true"><BlurLayers /></div>}
    </header>
  )
}

