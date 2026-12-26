import { vkVideo } from '../../../../shared/vk-video.mjs'
import { fetchList } from '../../shared/api/fetchList'
import { isMediaUrl, isRecord, isText } from '../../shared/api/validation'

type Destination = { id: string; slug: string; title: string }

export type Equipment = Destination & {
  articleIds?: string[]
  videos?: { id: string; title: string; url: string; description?: string; published?: string; cover: string | null }[]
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
    && (item.videos === undefined || (Array.isArray(item.videos) && item.videos.every(v =>
      isRecord(v) && isText(v.id) && isText(v.title) && (isMediaUrl(v.url) || !!vkVideo(v.url))
      && (v.description === undefined || typeof v.description === 'string')
      && (v.published === undefined || isText(v.published)) && (v.cover === null || isMediaUrl(v.cover)))))
    && Array.isArray(item.tags) && item.tags.every(isText)
    && Array.isArray(item.services) && item.services.every(destination) && destination(item)
}

export function getEquipment(signal = AbortSignal.timeout(10_000)) {
  return fetchList('/api/v1/equipment', signal, isEquipment)
}
