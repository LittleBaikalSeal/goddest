import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import type { Service } from '../../features/services'

function ServiceLink({ service }: { service: Service }) {
  return <a href={`/services/${service.slug}`} data-service-link="">{service.title}</a>
}

function Categories({ service }: { service: Service }) {
  return (
    <ul className="header-categories" id={`categories-${service.id}`} aria-label={`Разделы прайса — ${service.title}`}>
      {service.menuCategories.map(category => (
        <li key={category.id}>
          <a href={`/services/${service.slug}?priceCategory=${category.id}#prices`}>{category.title}</a>
        </li>
      ))}
    </ul>
  )
}

type ServicesProps = { services: Service[]; children: ReactNode }

export function MobileServices({ services, children }: ServicesProps) {
  const [expanded, setExpanded] = useState(false)
  const [selected, setSelected] = useState<string>()
  return (
    <li>
      {children}
      {services.length > 0 && (
        <button type="button" className="header-disclosure" aria-label="Направления услуг"
          aria-controls="mobile-services" aria-expanded={expanded} onClick={() => setExpanded(!expanded)} />
      )}
      {expanded && (
        <ul id="mobile-services">
          {services.map(service => (
            <li key={service.id}>
              <ServiceLink service={service} />
              {!!service.menuCategories?.length && (
                <button type="button" className="header-disclosure" aria-label={`Разделы — ${service.title}`}
                  aria-controls={`categories-${service.id}`} aria-expanded={selected === service.id}
                  onClick={() => setSelected(selected === service.id ? undefined : service.id)} />
              )}
              {selected === service.id && <Categories service={service} />}
            </li>
          ))}
        </ul>
      )}
    </li>
  )
}

export function DesktopServices({ services, children, open, onOpenChange }: ServicesProps & {
  open: boolean; onOpenChange: (open: boolean) => void
}) {
  const root = useRef<HTMLLIElement>(null)
  const [selected, setSelected] = useState<string>()
  if (!open && selected) setSelected(undefined)
  const active = open ? services.find(service => service.id === selected) : undefined
  const hover = useRef<number | undefined>(undefined)
  const focusOnOpen = useRef<'first' | 'last' | undefined>(undefined)

  function cancelHover() {
    window.clearTimeout(hover.current)
  }

  function select(id: string) {
    cancelHover()
    setSelected(id)
  }

  useLayoutEffect(() => {
    if (!open || !focusOnOpen.current) return
    root.current?.querySelector<HTMLAnchorElement>(`.header-directions li:${focusOnOpen.current}-child a`)?.focus()
    focusOnOpen.current = undefined
  }, [open])

  useEffect(() => {
    // The pointer may already be over the catalogue when the API responds.
    if (services.length && window.matchMedia('(hover: hover)').matches && root.current?.firstElementChild?.matches(':hover')) {
      onOpenChange(true)
    }
  }, [services.length, onOpenChange])

  useEffect(() => {
    if (!open) return
    function outside(event: Event) {
      if (!root.current?.contains(event.target as Node)) onOpenChange(false)
    }
    function escape(event: globalThis.KeyboardEvent) {
      if (event.key !== 'Escape') return
      if (root.current?.contains(document.activeElement)) root.current.querySelector('button')?.focus()
      onOpenChange(false)
    }
    document.addEventListener('keydown', escape)
    document.addEventListener('pointerdown', outside)
    document.addEventListener('focusin', outside)
    return () => {
      cancelHover()
      document.removeEventListener('keydown', escape)
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('focusin', outside)
    }
  }, [open, onOpenChange])

  function navigate(event: KeyboardEvent<HTMLLIElement>) {
    if (!services.length || event.altKey || event.ctrlKey || event.metaKey) return
    const target = event.target as HTMLElement
    const categories = target.closest('.header-categories')
    if (event.key === 'ArrowRight' && !categories && active?.menuCategories?.length) {
      event.preventDefault()
      root.current?.querySelector<HTMLAnchorElement>('.header-categories a')?.focus()
    } else if (event.key === 'ArrowLeft' && categories) {
      event.preventDefault()
      root.current?.querySelector<HTMLAnchorElement>('[data-selected] > a')?.focus()
    } else if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) {
      event.preventDefault()
      if (!open) {
        focusOnOpen.current = event.key === 'ArrowUp' || event.key === 'End' ? 'last' : 'first'
        onOpenChange(true)
        return
      }
      const list = categories || root.current?.querySelector('.header-directions')
      const links = Array.from(list?.querySelectorAll('a') ?? [])
      const index = links.findIndex(link => link.parentElement === target.parentElement)
      const next = event.key === 'Home' ? 0
        : event.key === 'End' ? links.length - 1
        : event.key === 'ArrowUp' ? (index <= 0 ? links.length - 1 : index - 1)
        : (index + 1) % links.length
      links[next]?.focus()
    }
  }

  return (
    <li className="header-services" ref={root} onKeyDown={navigate}
      onPointerOver={event => {
        if (services.length && event.pointerType === 'mouse' && event.target === event.currentTarget.firstElementChild) onOpenChange(true)
      }}
      onPointerLeave={event => {
        if (event.pointerType === 'mouse' && !root.current?.querySelector(':focus-visible')) onOpenChange(false)
      }}
      onClick={event => { if ((event.target as Element).closest('a')) onOpenChange(false) }}>
      {children}
      {services.length > 0 && (
        <>
          <button type="button" aria-label="Направления услуг" className="header-disclosure"
            aria-expanded={open} aria-controls="desktop-services" onClick={() => onOpenChange(!open)} />
          {open && <div className="header-services-panel" id="desktop-services">
            <ul className="header-directions">
              {services.map(service => (
                <li key={service.id} data-selected={service === active || undefined}
                  onFocus={() => select(service.id)}
                  onPointerEnter={event => {
                    if (event.pointerType !== 'mouse') return
                    // Allow diagonal movement across neighbouring rows into the active sublist.
                    if (active?.menuCategories?.length) hover.current = window.setTimeout(() => select(service.id), 160)
                    else select(service.id)
                  }}
                  onPointerLeave={cancelHover}>
                  <ServiceLink service={service} />
                  {!!service.menuCategories?.length && (
                    <button type="button" className="header-disclosure" aria-label={`Разделы — ${service.title}`}
                      aria-controls={`categories-${service.id}`} aria-expanded={service === active}
                      onClick={event => {
                        select(service.id)
                        if (!event.detail) root.current?.querySelector<HTMLAnchorElement>('.header-categories a')?.focus()
                      }} />
                  )}
                </li>
              ))}
            </ul>
            {!!active?.menuCategories?.length && <Categories key={active.id} service={active} />}
          </div>}
        </>
      )}
    </li>
  )
}
