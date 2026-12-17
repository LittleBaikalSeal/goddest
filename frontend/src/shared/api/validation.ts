import type { ImageSize } from '../../../../shared/work-frame.mjs'

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function isText(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0
}

export function isHttpUrl(value: unknown, base?: string): value is string {
  if (!isText(value)) return false
  try {
    const url = new URL(value, base)
    return (url.protocol === 'https:' || url.protocol === 'http:') && !url.username && !url.password
  } catch {
    return false
  }
}

export function isMediaUrl(value: unknown): value is string {
  return isHttpUrl(value, typeof value === 'string' && value.startsWith('/') ? window.location.origin : undefined)
}

export function hasImageSize(value: Record<string, unknown>): value is Record<string, unknown> & ImageSize {
  return typeof value.width === 'number' && Number.isSafeInteger(value.width) && value.width > 0 &&
    typeof value.height === 'number' && Number.isSafeInteger(value.height) && value.height > 0
}
