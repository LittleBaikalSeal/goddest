import { isMediaUrl, isRecord, isText } from '../../shared/api/validation'
import type { PriceCategory, PriceItem, PriceList } from './model'

function isCategory(value: unknown): value is PriceCategory {
  return isRecord(value) && isText(value.id) && isText(value.title)
    && (value.parentId === null || isText(value.parentId)) && Number.isInteger(value.position)
    && (value.image == null || isMediaUrl(value.image))
}

function isItem(value: unknown): value is PriceItem {
  return isRecord(value) && isText(value.id) && isText(value.title)
    && typeof value.description === 'string' && typeof value.medicalCode === 'string'
    && (value.durationMin === null || Number.isInteger(value.durationMin))
    && (value.image === null || isMediaUrl(value.image))
    && (value.serviceImage == null || isMediaUrl(value.serviceImage))
    && typeof value.isNew === 'boolean' && Number.isInteger(value.position)
    && isText(value.priceKind) && ['fixed','from','range','alternatives','unspecified'].includes(value.priceKind)
    && Array.isArray(value.options) && value.options.every(option => isRecord(option)
      && Number.isSafeInteger(option.amount) && (option.amountMax === null || Number.isSafeInteger(option.amountMax))
      && (option.oldAmount === null || Number.isSafeInteger(option.oldAmount)) && typeof option.label === 'string')
    && Array.isArray(value.placements) && value.placements.every(link => isRecord(link)
      && isText(link.categoryId) && Number.isInteger(link.position))
}

export async function fetchPrices(slug: string | undefined, signal: AbortSignal): Promise<PriceList> {
  const path = slug ? '/services/' + encodeURIComponent(slug) + '/prices' : '/prices'
  const response = await fetch('/api/v1' + path, {
    signal: AbortSignal.any([signal, AbortSignal.timeout(10_000)]), cache: 'no-store',
  })
  if (!response.ok) throw new Error('HTTP ' + response.status)
  const data: unknown = await response.json()
  if (!isRecord(data) || !Array.isArray(data.categories) || !data.categories.every(isCategory)
    || !Array.isArray(data.items) || !data.items.every(isItem)
    || new Set(data.items.map(item => item.id)).size !== data.items.length) {
    throw new Error('Некорректный прайс')
  }
  return { categories: data.categories, items: data.items }
}
