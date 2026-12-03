import { useEffect, useState } from 'react'
import type { PublicReview } from '../../../../shared/reviews'
import { reviewCard, type Review } from './data'

export function usePublishedReviews() {
  const [items, setItems] = useState<Review[] | null>(null)
  const [error, setError] = useState(false)
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    let pending = false
    async function refresh() {
      if (pending || document.hidden) return
      pending = true
      try {
        const response = await fetch('/api/reviews', { cache: 'no-store', signal: controller.signal })
        if (!response.ok) throw new Error()
        const data: PublicReview[] = await response.json()
        if (!Array.isArray(data)) throw new Error()
        if (!controller.signal.aborted) { setItems(data.map(reviewCard)); setError(false) }
      } catch { if (!controller.signal.aborted) setError(true) }
      finally { pending = false }
    }
    void refresh()
    const timer = window.setInterval(refresh, 60000)
    document.addEventListener('visibilitychange', refresh)
    return () => { controller.abort(); clearInterval(timer); document.removeEventListener('visibilitychange', refresh) }
  }, [attempt])
  return { items, error, retry: () => setAttempt(value => value + 1) }
}
