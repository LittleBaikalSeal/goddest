import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { accountUrl } from '../account'
import { bookingLink } from '../../features/booking'
import { showcase, useServices } from '../../features/services'
import { useHeaderScroll } from './useHeaderScroll'
import account from './assets/account.svg'
import logo from './assets/logo-header.svg'
import interiorLogo from './assets/logo-header-interior.svg'
import { BlurLayers } from '../../shared/ui/BlurLayers'
import { ArrowIcon } from '../../shared/ui/ArrowLink'
import { DesktopServices, MobileServices } from './HeaderServices'
import { MenuGlass } from './MenuGlass'
import './Header.css'
import './HeaderMenu.css'

const navigation = [
  ['Специалисты', '/specialists'],
  ['Работы', '/works'],
  ['Акции', '/promotions'],
  ['О центре', '/about'],
  ['Отзывы', '/reviews'],
  ['Контакты', '/contacts'],
]

function AccountLink() {
  return (
    <a href={accountUrl} role="link" aria-disabled={!accountUrl}
      aria-label="Личный кабинет" title={accountUrl ? 'Личный кабинет' : 'Личный кабинет пока недоступен'}
      className="hero-account rounded-full aria-disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-4">
      <img src={account} alt="" width="56" height="56" />
    </a>
  )
}

function MobileMenu({ children, bookingHref, close }: {
  children: ReactNode; bookingHref: string; close: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    const element = dialog.current
    if (!element) return
    element.showModal()
    const nav = element.querySelector('nav')!
    // Native overlay scrollbars disappear on touch devices. Keep a passive
    // position indicator in sync with both disclosure changes and scrolling.
    function indicate() {
      const ratio = nav.clientHeight / nav.scrollHeight
      nav.style.setProperty('--thumb-height', ratio < 1 ? ratio * nav.clientHeight + 'px' : '0px')
      nav.style.setProperty('--thumb-y', nav.scrollTop * ratio + 'px')
    }
    const observer = new ResizeObserver(indicate)
    observer.observe(nav)
    observer.observe(nav.firstElementChild!)
    nav.addEventListener('scroll', indicate)
    return () => {
      nav.removeEventListener('scroll', indicate)
      observer.disconnect()
      element.close()
    }
  }, [])

  return (
    <dialog className="header-mobile" aria-label="Меню" id="mobile-navigation" ref={dialog}
      onCancel={close}
      onClick={event => {
        if (event.target === event.currentTarget || (event.target as Element).closest('a[href]')) {
          event.currentTarget.close()
          close()
        }
      }}>
      <div className="header-mobile-top">
        <a href="/" aria-label="Богиня — главная"><img src={interiorLogo} alt="Богиня" width="194" height="52" /></a>
        <button type="button" aria-label="Закрыть меню" onClick={close} />
      </div>
      <nav aria-label="Основная навигация">{children}</nav>
      <div className="header-mobile-actions">
        <div aria-hidden="true"><BlurLayers smooth /></div>
        <a href={bookingHref} className="button-feedback button-feedback-dark">Записаться</a>
        <AccountLink />
      </div>
    </dialog>
  )
}

export function Header({ interior = false, active, bookingHref = bookingLink() }: {
  interior?: boolean; active?: string; bookingHref?: string
}) {
  const [mobileOpen, setMobileOpen] = useState(false)
  const [servicesOpen, setServicesOpen] = useState(false)
  const [keyboardFocus, setKeyboardFocus] = useState(false)
  const { desktop, position } = useHeaderScroll()
  const services = showcase(useServices(), 'menuPosition')
  const menuOpen = mobileOpen || servicesOpen
  const floating = position !== 'top' && (position !== 'leaving' || menuOpen || keyboardFocus)
  const dark = interior || floating

  useEffect(() => {
    if (!menuOpen) return
    const wide = window.matchMedia('(min-width: 1200px)')
    function close() {
      setMobileOpen(false)
      setServicesOpen(false)
    }
    wide.addEventListener('change', close)
    window.addEventListener('popstate', close)
    return () => {
      wide.removeEventListener('change', close)
      window.removeEventListener('popstate', close)
    }
  }, [menuOpen])

  function link(item: string, href: string) {
    return (
      <a href={href} aria-current={active === item && window.location.pathname === href ? 'page' : undefined}
        className={`whitespace-nowrap uppercase hero-nav-link ${item === active ? 'underline underline-offset-4' : 'opacity-60'}`}>{item}</a>
    )
  }
  const otherLinks = navigation.map(([item, href]) => <li key={item}>{link(item, href)}</li>)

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
        aria-label="Меню"
        aria-haspopup="dialog"
        className="hero-menu-toggle button-feedback rounded-full border border-white/60 px-5 py-2 text-sm font-medium"
        aria-expanded={mobileOpen}
        aria-controls={mobileOpen ? 'mobile-navigation' : undefined}
        onClick={() => setMobileOpen(true)}
      >
        Меню
      </button>
      {menuOpen && <MenuGlass />}
      {mobileOpen && (
        <MobileMenu bookingHref={bookingHref} close={() => setMobileOpen(false)}>
          <ul>
            <MobileServices services={services}>{link('Услуги', '/services')}</MobileServices>
            {otherLinks}
          </ul>
        </MobileMenu>
      )}

      <nav id="home-navigation" aria-label="Основная навигация" className="hero-navigation">
        <ul className="flex items-center gap-8">
          <DesktopServices services={services} open={servicesOpen} onOpenChange={setServicesOpen}>
            {link('Услуги', '/services')}
          </DesktopServices>
          {otherLinks}
        </ul>
      </nav>

      <div className="hero-header-actions flex shrink-0 items-center gap-2">
        <a href={bookingHref} className={`hero-header-booking button-feedback ${dark ? 'button-feedback-dark' : ''} flex h-14 shrink-0 items-center justify-center gap-4 rounded-full bg-white px-8 text-base font-semibold leading-5 tracking-[0.2px] uppercase text-primary-dark`}>
          Записаться
          <ArrowIcon light={dark} />
        </a>
        <AccountLink />
      </div>
      {desktop && <div className="hero-header-fade" aria-hidden="true"><BlurLayers /></div>}
    </header>
  )
}

