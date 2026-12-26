import './layout/MobilePage.css'
import { useTouchFeedback } from '../shared/hooks/useTouchFeedback'
import { lazy, useLayoutEffect } from 'react'
import { ChunkBoundary } from '../shared/ui/ChunkBoundary'
import { ContactsContext, usePublishedContacts } from '../features/contacts'
import { InteriorPage } from './layout/InteriorPage'
import { resolveRoute } from './routes'

const Page = lazy(async () => {
  const path = window.location.pathname.replace(/\/$/, '')
  if (!path) return import('./pages/HomePage')

  const page = await resolveRoute(path)
  return { default: () => <InteriorPage {...page} /> }
})

// A fragment may precede both the lazy route and the data for its target section.
function followFragment() {
  const observer = new MutationObserver(scrollToSection)
  let bookingArrival: AbortController | undefined
  function stop() {
    bookingArrival?.abort()
    observer.disconnect()
    window.removeEventListener('scroll', stop)
  }

  function scrollToSection() {
    const target = document.getElementById(window.location.hash.slice(1))
    if (!target) return false
    stop()
    target.scrollIntoView()
    // The form mounts before the showcases above it have received their data.
    // Keep a direct link in view only until the visitor takes control.
    const main = target.closest('main')
    if (target.id === 'booking' && main) {
      bookingArrival = new AbortController()
      const { signal } = bookingArrival
      const resize = new ResizeObserver(() => {
        if (!signal.aborted && window.location.hash === '#booking') target.scrollIntoView()
      })
      resize.observe(main)
      signal.addEventListener('abort', () => resize.disconnect(), { once: true })
      for (const event of ['pointerdown', 'wheel', 'touchstart', 'keydown']) {
        window.addEventListener(event, stop, { passive: true, capture: true, signal })
      }
    }
    return true
  }

  function follow() {
    stop()
    if (!window.location.hash || scrollToSection()) return
    observer.observe(document.querySelector('main') ?? document.body, { childList: true, subtree: true })
    window.addEventListener('scroll', stop)
  }

  follow()
  window.addEventListener('hashchange', follow)
  return () => {
    stop()
    window.removeEventListener('hashchange', follow)
  }
}

function CurrentPage() {
  const contacts = usePublishedContacts()
  useLayoutEffect(followFragment, [])
  return <ContactsContext value={contacts}><Page /></ContactsContext>
}

export default function App() {
  useTouchFeedback()
  return (
    <ChunkBoundary className="grid min-h-dvh place-content-center gap-6 text-center">
      <CurrentPage />
    </ChunkBoundary>
  )
}
