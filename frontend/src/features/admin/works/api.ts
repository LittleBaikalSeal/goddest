import { useEffect, useState } from 'react'
import type { ImageSize, ImageTransform } from '../../../../../shared/work-frame.mjs'
import { adminRequest } from '../api'

export type Side = 'before' | 'after'
export const sideTitle = { before: 'До', after: 'После' }
export type Asset = ImageSize & { id: string }
export type Photo = { asset: Asset; transform: ImageTransform }
export type Draft = {
  id: string
  title: string
  service: string
  category: string
  description: string
  position: number
  status: 'draft' | 'published'
  before?: Photo
  after?: Photo
  revision: string | null
}

export type SavedWork = Draft & { before: Photo; after: Photo; revision: string; createdAt: string; updatedAt: string }
const request = (path: string, init?: RequestInit) => adminRequest('/works' + path, init)

export async function listWorks(signal: AbortSignal): Promise<SavedWork[]> {
  return (await request('/', { signal })).json()
}

export async function uploadPhoto(id: string, file: File, signal: AbortSignal): Promise<Asset> {
  if (file.size > 15 * 1024 * 1024) throw new Error('Фото должно быть не больше 15 МБ.')
  return (await request(`/${id}/media`, {
    method: 'POST', headers: { 'Content-Type': 'application/octet-stream' }, body: file, signal,
  })).json()
}

export async function saveWork(draft: Draft, status: Draft['status']): Promise<SavedWork> {
  return (await request(`/${draft.id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      ...draft, status,
      before: draft.before && { assetId: draft.before.asset.id, transform: draft.before.transform },
      after: draft.after && { assetId: draft.after.asset.id, transform: draft.after.transform },
    }),
  })).json()
}

export async function removeWork(work: SavedWork) {
  await request(`/${work.id}`, { method: 'DELETE', headers: { 'If-Match': work.revision } })
}

export function useWorkMedia(id: string, assetId: string | undefined, variant: 'preview' | 'thumb') {
  const path = assetId && `/${id}/media/${assetId}/${variant}`
  const [media, setMedia] = useState<{ path: string; src?: string; error?: string }>()

  useEffect(() => {
    if (!path) return
    const controller = new AbortController()
    let src: string | undefined
    async function load(path: string) {
      try {
        const response = await request(path, { signal: controller.signal })
        const blob = await response.blob()
        if (controller.signal.aborted) return
        src = URL.createObjectURL(blob)
        setMedia({ path, src })
      } catch {
        if (!controller.signal.aborted) setMedia({ path, error: 'Не удалось открыть фото.' })
      }
    }
    void load(path)
    return () => {
      controller.abort()
      if (src) URL.revokeObjectURL(src)
    }
  }, [path])
  return media?.path === path ? media : undefined
}
