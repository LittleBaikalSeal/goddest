import './layout/MobilePage.css'
import { useTouchFeedback } from '../shared/hooks/useTouchFeedback'
import { lazy, useLayoutEffect } from 'react'
import { ChunkBoundary } from '../shared/ui/ChunkBoundary'
import { InteriorPage } from './layout/InteriorPage'
import { resolveRoute } from './routes'

const Page = lazy(async () => {
  const path = window.location.pathname.replace(/\/$/, '')
  if (!path) return import('./pages/HomePage')

  const page = await resolveRoute(path)
  return { default: () => <InteriorPage {...page} /> }
})

function CurrentPage() {
  useLayoutEffect(() => {
    // The browser may have tried to follow the fragment before the chunk arrived.
    const hash = window.location.hash.slice(1)
    if (hash) document.getElementById(hash)?.scrollIntoView()
  }, [])
  return <Page />
}

export default function App() {
  useTouchFeedback()
  return (
    <ChunkBoundary className="grid min-h-dvh place-content-center gap-6 text-center">
      <CurrentPage />
    </ChunkBoundary>
  )
}
