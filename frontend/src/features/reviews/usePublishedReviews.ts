import { useState } from 'react'
import type { PublicReview } from '../../../../shared/reviews'
import type { ReviewMedia } from '../../../../shared/review-media'
import { hasImageSize, isMediaUrl, isRecord, isText } from '../../shared/api/validation'
import { fetchList } from '../../shared/api/fetchList'
import { usePolling } from '../../shared/hooks/usePolling'
import { reviewCard } from './data'

function isMedia(value: unknown, kind: ReviewMedia['kind']): value is ReviewMedia {
  return isRecord(value) && isText(value.id) && value.kind === kind && isMediaUrl(value.url) &&
    isText(value.mime) && value.mime.startsWith(kind === 'photo' ? 'image/' : 'video/') && hasImageSize(value)
}

function isReview(value: unknown): value is PublicReview {
  return isRecord(value) && isText(value.id) && isText(value.externalId) && isText(value.author) &&
    typeof value.text === 'string' && isText(value.date) && typeof value.branch === 'string' &&
    typeof value.rating === 'number' && value.rating >= 1 && value.rating <= 5 &&
    (value.source === 'manual' || value.source === 'yandex' || value.source === '2gis') &&
    typeof value.sourceUrl === 'string' && (value.avatar === undefined || isMediaUrl(value.avatar)) &&
    (value.contactId === undefined || isText(value.contactId)) &&
    (value.publishedAt === undefined || typeof value.publishedAt === 'string') &&
    (value.photos === undefined || (Array.isArray(value.photos) && value.photos.every(photo => isMedia(photo, 'photo')))) &&
    (value.video === undefined || isMedia(value.video, 'video')) &&
    (isText(value.text) || !!value.photos?.length || !!value.video)
}

async function loadReviews(signal: AbortSignal) {
  const reviews = await fetchList('/api/reviews', signal, isReview)
  signal.throwIfAborted()
  return reviews.map(reviewCard)
}

export function usePublishedReviews() {
  const [attempt, setAttempt] = useState(0)
  const result = usePolling(loadReviews, 60_000, attempt)
  return { ...result, retry: () => setAttempt(value => value + 1) }
}
