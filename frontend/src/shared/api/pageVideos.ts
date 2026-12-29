import { vkVideo } from '../../../../shared/vk-video.mjs'
import { isMediaUrl, isRecord, isText } from './validation'

export type PageVideo = {
  id: string
  title: string
  url: string
  description?: string
  published?: string
  cover: string | null
}

export function isPageVideo(v: unknown): v is PageVideo {
  return isRecord(v) && isText(v.id) && isText(v.title) && (isMediaUrl(v.url) || !!vkVideo(v.url))
    && (v.description === undefined || typeof v.description === 'string')
    && (v.published === undefined || isText(v.published)) && (v.cover === null || isMediaUrl(v.cover))
}
