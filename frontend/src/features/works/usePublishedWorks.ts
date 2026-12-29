import { useCallback } from 'react'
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
  return isRecord(value) && isText(value.id) && isText(value.title) &&
    (value.categoryId === null || isText(value.categoryId)) && (value.category === null || isText(value.category)) &&
    Array.isArray(value.serviceIds) && value.serviceIds.every(isText) &&
    (value.service === undefined || typeof value.service === 'string') &&
    (value.description === undefined || typeof value.description === 'string') &&
    isPhoto(value.before) && isPhoto(value.after)
}

export function usePublishedWorks(serviceId?: string) {
  const loadWorks = useCallback((signal: AbortSignal) => {
    const query = serviceId ? '?serviceId=' + encodeURIComponent(serviceId) : ''
    return fetchList('/api/v1/works' + query, signal, isWork)
  }, [serviceId])
  return usePolling(loadWorks, 15_000)
}
