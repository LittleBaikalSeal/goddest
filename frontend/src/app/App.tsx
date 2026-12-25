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
  function stop() {
    observer.disconnect()
    window.removeEventListener('scroll', stop)
  }

  function scrollToSection() {
    const target = document.getElementById(window.location.hash.slice(1))
    if (!target) return false
    stop()
    target.scrollIntoView()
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
