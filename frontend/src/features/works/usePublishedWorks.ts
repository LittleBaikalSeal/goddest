import { fillsFrame, type ImageTransform } from '../../../../shared/work-frame.mjs'
import { hasImageSize, isMediaUrl, isRecord, isText } from '../../shared/api/validation'
import { fetchList } from '../../shared/api/fetchList'
import { usePolling } from '../../shared/hooks/usePolling'
import type { Work } from './types'

function isTransform(value: unknown): value is ImageTransform {
  return isRecord(value) && [value.offsetX, value.offsetY, value.scale, value.rotation].every(Number.isFinite)
}

function isPhoto(value: unknown): value is Work['before'] {
  if (typeof value === 'string') return isMediaUrl(value)
  return isRecord(value) && isMediaUrl(value.src) && hasImageSize(value) &&
    isTransform(value.transform) && fillsFrame(value, value.transform)
}

function isWork(value: unknown): value is Work {
  return isRecord(value) && isText(value.id) && isText(value.category) && isText(value.title) &&
    (value.service === undefined || typeof value.service === 'string') &&
    (value.description === undefined || typeof value.description === 'string') &&
    isPhoto(value.before) && isPhoto(value.after)
}

function loadWorks(signal: AbortSignal) {
  return fetchList('/api/works', signal, isWork)
}

export function usePublishedWorks() {
  return usePolling(loadWorks, 15_000)
}
