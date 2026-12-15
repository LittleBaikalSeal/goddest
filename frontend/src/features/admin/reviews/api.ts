import { useEffect, useState } from 'react'
import type { ReviewLimits, ReviewMedia } from '../../../../../shared/review-media'
import type { StoredReview } from '../../../../../shared/reviews'
import { adminRequest } from '../api'
import { adminAuthorization } from '../telegram'

export type ReviewDraft = { id: string; revision: string | null; contactId: string; source: StoredReview['source']; rating: number; text: string; photos: ReviewMedia[]; video?: ReviewMedia }
const reviewRequest = (path: string, init?: RequestInit) => adminRequest('/reviews' + path, init)

export async function listReviews(signal: AbortSignal): Promise<StoredReview[]> {
  return (await reviewRequest('', { signal })).json()
}

export async function getReviewLimits(signal: AbortSignal): Promise<ReviewLimits> {
  return (await reviewRequest('/config', { signal })).json()
}

export async function removeReview(review: StoredReview) {
  await reviewRequest('/' + review.id, { method: 'DELETE', headers: { 'If-Match': review.revision } })
}

export async function toggleReviewStatus(review: StoredReview): Promise<StoredReview> {
  const response = await reviewRequest('/' + review.id, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ revision: review.revision, status: review.status === 'published' ? 'pending' : 'published' }),
  })
  return response.json()
}

export async function saveReview(draft: ReviewDraft, status: 'pending' | 'published'): Promise<StoredReview> {
  return (await reviewRequest('/' + draft.id, { method: 'PUT', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...draft, status, photos: draft.photos.map(photo => photo.id), video: draft.video?.id ?? null }) })).json()
}
export function discardMedia(id: string, assetId: string) {
  return reviewRequest(`/${id}/media/${assetId}`, { method: 'DELETE' })
}
export function uploadMedia(id: string, kind: 'photo' | 'video', file: File, signal: AbortSignal, progress: (value: number) => void): Promise<ReviewMedia> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    const abort = () => xhr.abort()
    xhr.open('POST', `/api/admin/reviews/${id}/media/${kind}`)
    xhr.timeout = 15 * 60 * 1000
    const auth = adminAuthorization()
    if (auth) xhr.setRequestHeader('Authorization', auth)
    xhr.setRequestHeader('Content-Type', 'application/octet-stream')
    xhr.upload.onprogress = event => { if (event.lengthComputable) progress(Math.round(event.loaded / event.total * 100)) }
    const fail = (message: string) => reject(new Error(message))
    xhr.onload = () => {
      let body
      try { body = JSON.parse(xhr.responseText) } catch { fail('Не удалось прочитать ответ сервера. Повторите загрузку.'); return }
      if (xhr.status >= 200 && xhr.status < 300) resolve(body)
      else fail(body?.error?.message || 'Не удалось загрузить файл.')
    }
    xhr.onerror = () => fail('Соединение прервано. Проверьте сеть и повторите загрузку файла.')
    xhr.ontimeout = () => fail('Время загрузки истекло. Повторите загрузку.')
    xhr.onabort = () => fail('Загрузка отменена. Файл можно выбрать повторно.')
    xhr.onloadend = () => signal.removeEventListener('abort', abort)
    signal.addEventListener('abort', abort, { once: true })
    if (signal.aborted) { fail('Загрузка отменена.'); return }
    xhr.send(file)
  })
}

export function useReviewMedia(id: string, asset: ReviewMedia, local?: string, enabled = true, attempt = 0) {
  const [result, setResult] = useState<{ key: string; src?: string; error?: string }>()
  const key = `${id}/${asset.id}/${attempt}`
  useEffect(() => {
    if (local || !enabled) return
    const controller = new AbortController()
    let url: string | undefined
    async function load() {
      try {
        if (asset.kind === 'video') {
          const response = await reviewRequest(`/${id}/media/${asset.id}/access`, { method: 'POST', signal: controller.signal })
          const grant: { url: string } = await response.json()
          if (!controller.signal.aborted) setResult({ key, src: grant.url })
        } else {
          const response = await reviewRequest(`/${id}/media/${asset.id}`, { signal: controller.signal })
          const blob = await response.blob()
          if (controller.signal.aborted) return
          url = URL.createObjectURL(blob)
          setResult({ key, src: url })
        }
      } catch { if (!controller.signal.aborted) setResult({ key, error: 'Не удалось загрузить предпросмотр.' }) }
    }
    void load()
    return () => { controller.abort(); if (url) URL.revokeObjectURL(url) }
  }, [asset.id, asset.kind, id, key, local, enabled, attempt])
  return local ? { src: local, error: undefined } : result?.key === key ? result : undefined
}
