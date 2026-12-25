import { matchesSearch, searchTerms, searchText } from '../../../../shared/search.mjs'
import { rubleAmount } from '../services'

export type PriceCategory = {
  image?: string | null
  id: string
  title: string
  parentId: string | null
  position: number
}

export type PriceOption = {
  amount: number
  amountMax: number | null
  oldAmount: number | null
  label: string
}

export type PriceItem = {
  serviceImage?: string | null
  id: string
  title: string
  description: string
  medicalCode: string
  durationMin: number | null
  image: string | null
  isNew: boolean
  position: number
  priceKind: 'fixed' | 'from' | 'range' | 'alternatives' | 'unspecified'
  options: PriceOption[]
  placements: { categoryId: string; position: number }[]
}

export type PriceList = { categories: PriceCategory[]; items: PriceItem[] }
type Quote = Pick<PriceItem, 'priceKind' | 'options'>

function formatOptions({ priceKind, options }: Quote, previous: boolean) {
  if (priceKind === 'unspecified' || !options.length) return ''
  const values = options.map(option => {
    const amount = previous ? option.oldAmount : option.amount
    if (amount === null) return '—'
    const label = option.label ? option.label + ' ' : ''
    const upper = option.amountMax === null ? '' : '–' + rubleAmount(option.amountMax)
    return label + rubleAmount(amount) + upper
  })
  return (priceKind === 'from' ? 'от ' : '') + values.join(' / ') + ' ₽'
}

// Imported titles may already contain the exact time, including e.g. «1 ч 30 мин».
export function durationLabel(title: string, minutes?: number | null) {
  if (!minutes) return ''
  const suffix = title.trim().match(/(?:^|\D)(?:(\d+)\s*ч(?:ас[аов]*)?\s*)?(?:(\d+)\s*мин(?:ут(?:а|ы)?)?)?\.?$/i)
  const embedded = Number(suffix?.[1] ?? 0) * 60 + Number(suffix?.[2] ?? 0)
  return embedded === minutes ? '' : minutes + ' мин'
}

export function formatPrice(item: Quote) {
  return formatOptions(item, false)
}

export function formatOldPrice(item: Quote) {
  return item.options.some(option => option.oldAmount !== null) ? formatOptions(item, true) : ''
}

type Searchable = Quote & Pick<PriceItem, 'title' | 'medicalCode'>

export function priceSearchText(item: Searchable, value = formatPrice(item)) {
  // Both alphabets occur in the source codes. Keep the original text for display.
  const code = item.medicalCode.toUpperCase()
  return searchText(item.title, value, code.replaceAll('A', 'А'), code.replaceAll('А', 'A'))
}

export function matchesPrice(item: Searchable, query: string) {
  return matchesSearch(priceSearchText(item), searchTerms(query))
}

// The API supplies categories in preorder. In a filtered view use the first matching
// placement in this branch, even when the item also belongs to an earlier branch.
export function categoryRows<T extends Pick<PriceItem, 'placements' | 'id'>>(
  list: { categories: PriceCategory[]; items: T[] }, categoryId: string,
) {
  if (!categoryId) return list.items
  const rank = new Map<string, number>()
  for (const category of list.categories) {
    if (category.id === categoryId || (category.parentId && rank.has(category.parentId))) {
      rank.set(category.id, rank.size)
    }
  }
  return list.items.flatMap(item => {
    const placements = item.placements.flatMap(({ categoryId, position }) => {
      const index = rank.get(categoryId)
      return index === undefined ? [] : [{ index, position }]
    })
    if (!placements.length) return []
    const first = placements.reduce((a, b) => a.index < b.index ? a : b)
    return [{ ...first, item }]
  }).sort((a, b) => a.index - b.index || a.position - b.position || a.item.id.localeCompare(b.item.id))
    .map(row => row.item)
}
