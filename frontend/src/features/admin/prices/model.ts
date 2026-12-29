import { validPriceOptions } from '../../../../../shared/price-options.mjs'
import type { PriceCategory, PriceItem, PriceOption } from '../../prices'
import { adminRequest } from '../api'
import { inputAmount, money, states, type Version } from '../content'

export type Category = PriceCategory & Version & { imageId: string | null }
export type Item = Omit<PriceItem, 'image'> & Version & { imageId: string | null; serviceIds: string[]; specialistIds: string[] }
export type Prices = { items: Item[]; categories: Category[] }
export type Selection = {
  showPrice: boolean
  priceItemIds: string[]
  priceCategoryIds: string[]
  hiddenMenuCategoryIds: string[]
}
export type ServiceLink = { id: string; title: string }

export async function getPrices(signal: AbortSignal): Promise<Prices> {
  return (await adminRequest('/v1/prices', { signal })).json()
}

export const priceKinds = {
  fixed: 'Фиксированная цена',
  from: 'Цена «от»',
  range: 'Диапазон',
  alternatives: 'Несколько сумм',
  unspecified: 'Без цены',
}

export function optionDraft(option?: PriceOption) {
  return {
    amount: inputAmount(option?.amount),
    oldAmount: inputAmount(option?.oldAmount),
    amountMax: inputAmount(option?.amountMax),
    label: option?.label ?? '',
  }
}

export type OptionDraft = ReturnType<typeof optionDraft>

export function readOptions(kind: PriceItem['priceKind'], drafts: OptionDraft[]): PriceOption[] {
  if (kind === 'unspecified') return []
  const rows = kind === 'alternatives' ? drafts : drafts.slice(0, 1)
  const options = rows.map(row => ({
    amount: money(row.amount)!,
    amountMax: kind === 'range' ? money(row.amountMax) : null,
    oldAmount: kind === 'range' ? null : money(row.oldAmount, true),
    label: row.label.trim(),
  }))
  if (!validPriceOptions(kind, options)) {
    throw new Error(kind === 'range'
      ? 'В поле «Максимум, ₽» укажите сумму больше, чем в поле «Минимум, ₽».'
      : 'Старая цена должна быть выше новой. Для вариантов без скидки оставьте старую цену пустой.')
  }
  return options
}

// The server sends parents before children, so we can build paths in one pass.
export function paths(categories: Category[], exclude?: string) {
  const names = new Map<string, string>()
  for (const row of categories) {
    if (row.id === exclude || (row.parentId && !names.has(row.parentId))) continue
    const parent = row.parentId ? names.get(row.parentId) + ' / ' : ''
    const status = row.status === 'published' ? '' : ' (' + states[row.status] + ')'
    names.set(row.id, parent + row.title + status)
  }
  return names
}

export function nextPosition(rows: { position: number }[]) {
  return Math.min(99999, Math.max(-1, ...rows.map(row => row.position)) + 1)
}

export function quote(kind: PriceItem['priceKind'], drafts: OptionDraft[]) {
  try {
    return { priceKind: kind, options: readOptions(kind, drafts) }
  } catch {
    return null
  }
}
