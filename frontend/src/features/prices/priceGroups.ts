import { searchText } from '../../../../shared/search.mjs'
import { categoryRows, durationLabel, formatOldPrice, formatPrice, priceSearchText, type PriceList, type PriceCategory } from './model'

// Categories arrive in preorder. Keep the whole path for search and links,
// even when only the last part is needed as a visible heading.
export function pricePaths(categories: PriceCategory[]) {
  const paths = new Map<string, PriceCategory[]>()
  for (const category of categories) {
    const parent = category.parentId && paths.get(category.parentId)
    paths.set(category.id, parent ? [...parent, category] : [category])
  }
  return paths
}

// If a parent lists several methods in its title, a term naming one
// child should not bring in its siblings (e.g. «диодный»). A full parent
// title or the beginning of that title still matches the entire branch.
function categoryMatches(categories: PriceCategory[], terms: string[]) {
  const query = terms.join(' ')
  const names = categories.map(c => ({ ...c, title: searchText(c.title).trim() }))
  return terms.map(term => {
    const specific = new Set(names.filter(c => c.title.startsWith(term)).map(c => c.parentId))
    const matches = names.filter(c => c.title.includes(term) && (
      !specific.has(c.id) || c.title.startsWith(term) || query.includes(c.title)
    ))
    return { term, ids: new Set(matches.map(c => c.id)) }
  })
}

export function priceRows(list: PriceList, paths: ReturnType<typeof pricePaths>, root: string, terms: string[], target?: string) {
  const rank = new Map(list.categories.map((c, i) => [c.id, i]))
  const filters = categoryMatches(list.categories, terms)
  const rows = list.items.flatMap(item => {
    const value = formatPrice(item)
    const text = priceSearchText(item, value)
    const placements = item.placements.filter(({ categoryId }) => {
      const path = paths.get(categoryId)
      return path && (!root || path[0].id === root)
        && filters.every(({ term, ids }) => text.includes(term) || path.some(c => ids.has(c.id)))
    })
    if (!placements.length) return []
    // A shared item occupies one slot. A direct link takes precedence over
    // the default first matching placement, without duplicating the item.
    const order = (id: string) => rank.get(id) ?? Infinity
    placements.sort((a, b) => order(a.categoryId) - order(b.categoryId))
    const placement = placements.find(p => paths.get(p.categoryId)?.some(c => c.id === target)) ?? placements[0]
    const path = paths.get(placement.categoryId)
    if (!path) return []
    return [{
      ...item, value, placements: [placement], photoPlacements: placements, path,
      duration: durationLabel(item.title, item.durationMin), code: item.medicalCode, oldPrice: formatOldPrice(item),
    }]
  })
  // In "All", respect the service's own ordering of groups and direct items.
  if (root) return categoryRows({ categories: list.categories, items: rows }, root)
  const groups = new Map<string, typeof rows>()
  for (const row of rows) {
    const id = row.placements[0].categoryId
    const group = groups.get(id) ?? []
    group.push(row)
    groups.set(id, group)
  }
  return [...groups.values()].flat()
}
