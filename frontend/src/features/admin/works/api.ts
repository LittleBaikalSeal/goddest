import { useAdminImage } from '../useAdminImage'
import type { ImageSize, ImageTransform } from '../../../../../shared/work-frame.mjs'
import { list, write } from '../content'

export type Side = 'before' | 'after'
export const sideTitle = { before: 'До', after: 'После' }
type Asset = ImageSize & { id: string }
type Photo = { asset: Asset; transform: ImageTransform }
export type Draft = {
  id: string
  title: string
  service: string
  serviceIds: string[]
  categoryId: string | null
  description: string
  position: number
  status: 'draft' | 'published' | 'hidden'
  before?: Photo | null
  after?: Photo | null
  revision: string | null
}

export type SavedWork = Draft & { revision: string; createdAt: string; updatedAt: string }

export function listWorks(signal: AbortSignal) {
  return list<SavedWork>('works', signal)
}

export function saveWork(draft: Draft, status: Draft['status']) {
  const { id, revision, title, description, position, categoryId, serviceIds, before, after } = draft
  if (revision && status === 'hidden' && draft.status === 'published')
    return write('works', { id, revision }, { status }, true)
  const side = (photo?: Photo | null) => photo ? { assetId: photo.asset.id, transform: photo.transform } : null
  return write('works', revision ? { id, revision } : undefined, {
    ...(!revision && { id }), title, description, position, categoryId, serviceIds, status,
    before: side(before), after: side(after),
  })
}

export function removeWork(work: SavedWork) {
  return write('works', work)
}

export function useWorkMedia(assetId: string | undefined, variant: 'work-preview' | 'thumb') {
  return useAdminImage(assetId && '/v1/media/' + assetId + '/' + variant)
}
