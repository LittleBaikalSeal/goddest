import { useState } from 'react'
import type { PublicReview } from '../../../../shared/reviews'
import { fetchList } from '../../shared/api/fetchList'
import { usePolling } from '../../shared/hooks/usePolling'
import { reviewCard } from './data'

async function loadReviews(signal: AbortSignal) {
  const reviews = await fetchList<PublicReview>('/api/reviews', signal)
  signal.throwIfAborted()
  return reviews.map(reviewCard)
}

export function usePublishedReviews() {
  const [attempt, setAttempt] = useState(0)
  const result = usePolling(loadReviews, 60_000, attempt)
  return { ...result, retry: () => setAttempt(value => value + 1) }
}
