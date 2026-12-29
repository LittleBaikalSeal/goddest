import { useLayoutEffect, useState } from 'react'

function path(url: URL) {
  return url.pathname.replace(/\/(?:index\.html)?$/, '')
}

function destination() {
  const url = new URL(window.location.href)
  return { category: url.searchParams.get('priceCategory') ?? '', item: url.searchParams.get('priceItem'), anchor: url.hash === '#prices' }
}

// Route changes normally load a new document. Only the already mounted
// service needs a local transition (including a second click on the same URL).
export function usePriceNavigation(individual: boolean, ready: boolean) {
  const [visit, setVisit] = useState(() => ({ ...destination(), key: 0 }))
  useLayoutEffect(() => {
    if (!individual) return
    function update() {
      const next = destination()
      setVisit(current => ({ ...next, key: current.key + 1 }))
    }
    function follow(event: MouseEvent) {
      if (event.defaultPrevented || event.button || event.altKey || event.shiftKey || event.ctrlKey || event.metaKey) return
      const link = event.target instanceof Element && event.target.closest<HTMLAnchorElement>('a[href]')
      if (!link || link.target || link.hasAttribute('download')) return
      const url = new URL(link.href)
      const current = new URL(window.location.href)
      if (url.origin !== current.origin || path(url) !== path(current)) return
      if (!link.hasAttribute('data-service-link') && url.hash !== '#prices') return
      event.preventDefault()
      if (url.href !== current.href) window.history.pushState(null, '', url.href)
      update()
      if (!url.hash) window.scrollTo(0, 0)
    }
    document.addEventListener('click', follow, true)
    window.addEventListener('popstate', update)
    return () => {
      document.removeEventListener('click', follow, true)
      window.removeEventListener('popstate', update)
    }
  }, [individual])

  // App resolves #prices after loading. Refine the target only once the
  // requested page has rendered, including on history and same-URL visits.
  useLayoutEffect(() => {
    if (!individual || !ready || !visit.anchor) return
    const frame = requestAnimationFrame(() => {
      const section = document.getElementById('prices')
      if (!section) return
      const filter = section.querySelector<HTMLElement>('.catalogue-toolbar [aria-pressed=true]')
      const strip = filter?.parentElement
      if (filter && strip && strip.scrollWidth > strip.clientWidth) {
        strip.scrollLeft += filter.getBoundingClientRect().left - strip.getBoundingClientRect().left
      }
      const row = section.querySelector<HTMLElement>('[data-price-target]')
      if (row || visit.key) {
        const target = row ?? section
        target.focus({ preventScroll: true })
        target.scrollIntoView()
      }
    })
    return () => cancelAnimationFrame(frame)
  }, [individual, ready, visit])
  return visit
}
