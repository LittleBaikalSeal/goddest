import { vkVideo } from '../../../../shared/vk-video.mjs'
import { useMemo, useState } from 'react'
import type { ReviewMedia } from '../../../../shared/review-media'
import { hasImageSize, isMediaUrl, isRecord, isText } from '../../shared/api/validation'
import { fetchList } from '../../shared/api/fetchList'
import { usePolling } from '../../shared/hooks/usePolling'
import { reviewCard, type PublishedReview } from './data'

function isMedia(value: unknown, kind: ReviewMedia['kind']): value is ReviewMedia {
  if (!isRecord(value) || !isText(value.id) || value.kind !== kind || (value.cover != null && !isMediaUrl(value.cover))) return false
  if (kind === 'video' && value.vk) return vkVideo(value.vk) === value.url && value.url === value.vk
  return isMediaUrl(value.url) &&
    isText(value.mime) && value.mime.startsWith(kind === 'photo' ? 'image/' : 'video/') && hasImageSize(value)
}

function isReview(value: unknown): value is PublishedReview {
  return isRecord(value) && isText(value.id) && isText(value.author) &&
    (value.pinPosition == null || [1, 2, 3].some(position => position === value.pinPosition)) &&
    (value.fromClinicSite === undefined || typeof value.fromClinicSite === 'boolean') &&
    (value.isDemo === undefined || typeof value.isDemo === 'boolean') &&
    typeof value.text === 'string' && isText(value.date) && typeof value.branch === 'string' &&
    (value.rating === null || (typeof value.rating === 'number' && value.rating >= 1 && value.rating <= 5)) &&
    (value.source === 'manual' || value.source === 'yandex' || value.source === '2gis') &&
    (value.avatar === undefined || isMediaUrl(value.avatar)) &&
    (value.branchId === null || isText(value.branchId)) &&
    Array.isArray(value.serviceIds) && value.serviceIds.every(isText) &&
    Array.isArray(value.specialistIds) && value.specialistIds.every(isText) &&
    (value.publishedAt == null || typeof value.publishedAt === 'string') &&
    Array.isArray(value.photos) && value.photos.every(photo => isMedia(photo, 'photo')) &&
    (value.video === undefined || isMedia(value.video, 'video')) &&
    (isText(value.text) || !!value.photos?.length || !!value.video)
}

function loadReviews(signal: AbortSignal) {
  return fetchList('/api/v1/reviews', signal, isReview)
}

export function usePublishedReviews(multiplePreviews = true) {
  const [attempt, setAttempt] = useState(0)
  const { items, error } = usePolling(loadReviews, 60_000, attempt)
  const cards = useMemo(() => items?.map(item => reviewCard(item, multiplePreviews)) ?? null, [items, multiplePreviews])
  return { items: cards, error, retry: () => setAttempt(value => value + 1) }
}
