import { isPageVideo, type PageVideo } from '../../shared/api/pageVideos'
import { fetchList } from '../../shared/api/fetchList'
import { isRecord, isText } from '../../shared/api/validation'

type Destination = { id: string; slug: string; title: string }

export type Equipment = Destination & {
  articleIds?: string[]
  videos?: PageVideo[]
  tags: string[]
  effect: string
  services: Destination[]
}

function destination(value: unknown): value is Destination {
  return isRecord(value) && isText(value.id) && isText(value.title) && isText(value.slug)
    && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value.slug)
}

function isEquipment(item: unknown): item is Equipment {
  return isRecord(item) && typeof item.effect === 'string'
    && (item.articleIds === undefined || (Array.isArray(item.articleIds) && item.articleIds.every(isText)))
    && (item.videos === undefined || (Array.isArray(item.videos) && item.videos.every(isPageVideo)))
    && Array.isArray(item.tags) && item.tags.every(isText)
    && Array.isArray(item.services) && item.services.every(destination) && destination(item)
}

export function getEquipment(signal = AbortSignal.timeout(10_000)) {
  return fetchList('/api/v1/equipment', signal, isEquipment)
}
