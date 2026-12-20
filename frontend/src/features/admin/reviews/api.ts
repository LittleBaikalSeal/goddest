import { useEffect, useState } from 'react'
import type { ReviewLimits, ReviewMedia } from '../../../../../shared/review-media'
import type { StoredReview } from '../../../../../shared/reviews'
import { adminRequest } from '../api'
import { list, uploadWithProgress, write } from '../content'

export type ReviewDraft = Omit<StoredReview, 'revision'> & { revision: string | null }

export function listReviews(signal: AbortSignal) {
  return list<StoredReview>('reviews', signal)
}

export async function getReviewLimits(signal: AbortSignal): Promise<ReviewLimits> {
  return (await adminRequest('/v1/reviews/config', { signal })).json()
}

export async function setReviewPin(review: StoredReview, pinPosition: number | null): Promise<StoredReview> {
  const response = await adminRequest('/v1/reviews/' + review.id + '/pin', {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', 'If-Match': '"' + review.revision + '"' },
    body: JSON.stringify({ pinPosition }),
  })
  return response.json()
}

export const removeReview = (review: StoredReview) => write('reviews', review)
export const toggleReviewStatus = (review: StoredReview) =>
  write('reviews', review, { status: review.status === 'published' ? 'hidden' : 'published' }, true)

export function saveReview(draft: ReviewDraft, status: 'pending' | 'published'): Promise<StoredReview> {
  const { id, revision, sourceId, author, date, branchId, source, rating, text, photos, video, serviceIds, specialistIds } = draft
  const links = { serviceIds, specialistIds }
  return write<StoredReview>('reviews', revision ? { ...draft, revision } : undefined, sourceId === 'manual' ? {
    ...links, ...(!revision && { id }), author, date, branchId, source, rating, text, status, photos: photos.map(photo => photo.id), video: video?.id ?? null,
  } : links)
}

export async function discardMedia(assetId: string) {
  const path = '/v1/media/' + assetId
  const { revision } = await (await adminRequest(path)).json()
  await adminRequest(path, { method: 'DELETE', headers: { 'If-Match': '"' + revision + '"' } })
}

export async function uploadMedia(kind: 'photo' | 'video', file: File, signal: AbortSignal, progress: (value: number) => void): Promise<ReviewMedia> {
  const uploaded = await uploadWithProgress(kind === 'photo' ? 'review' : 'review-video', file, signal, progress)
  return { id: uploaded.assetId, kind, mime: file.type, width: uploaded.width, height: uploaded.height, url: '' }
}

export function useReviewMedia(asset: ReviewMedia, local?: string, enabled = true, attempt = 0) {
  const [result, setResult] = useState<{ key: string; src?: string; error?: string }>()
  const key = `${asset.id}/${attempt}`
  useEffect(() => {
    if (local || !enabled) return
    const controller = new AbortController()
    let url: string | undefined
    async function load() {
      try {
        if (asset.kind === 'video') {
          const response = await adminRequest(`/v1/media/${asset.id}/access`, { method: 'POST', signal: controller.signal })
          const grant: { url: string } = await response.json()
          if (!controller.signal.aborted) setResult({ key, src: grant.url })
        } else {
          const response = await adminRequest(`/v1/media/${asset.id}/work-preview`, { signal: controller.signal })
          const blob = await response.blob()
          if (controller.signal.aborted) return
          url = URL.createObjectURL(blob)
          setResult({ key, src: url })
        }
      } catch { if (!controller.signal.aborted) setResult({ key, error: 'Не удалось загрузить предпросмотр.' }) }
    }
    void load()
    return () => { controller.abort(); if (url) URL.revokeObjectURL(url) }
  }, [asset.id, asset.kind, key, local, enabled, attempt])
  return local ? { src: local, error: undefined } : result?.key === key ? result : undefined
}
