export type PriceCategory = { id: string; parentId: string | null; position: number }
export type PriceKind = 'fixed' | 'from' | 'range' | 'alternatives' | 'unspecified'
export type Rate = {
  id: string
  priceKind: PriceKind
  options: { amount: number }[]
  placements: { categoryId: string; position: number }[]
}
export type Selection = { priceItemIds: string[]; priceCategoryIds: string[]; showPrice: boolean }

export function servicePrice(items: Rate[], showPrice: boolean) {
  let amount: number | null = null
  let priceFrom = false
  if (showPrice) {
    for (const item of items) {
      for (const option of item.options) {
        if (item.priceKind !== 'fixed' || (amount !== null && amount !== option.amount)) priceFrom = true
        if (amount === null || option.amount < amount) amount = option.amount
      }
    }
  }
  return { amount, priceFrom }
}

function byPosition(a: { id: string; position: number }, b: { id: string; position: number }) {
  return a.position - b.position || a.id.localeCompare(b.id)
}

// The public query omits drafts and hidden categories. Walk from roots so a
// published child under a hidden ancestor cannot resurrect a direct item link.
export function priceIndex<C extends PriceCategory, I extends Rate>(categories: C[], items: I[]) {
  const children = new Map<string | null, C[]>()
  for (const category of categories) {
    const siblings = children.get(category.parentId) ?? []
    siblings.push(category)
    children.set(category.parentId, siblings)
  }
  for (const siblings of children.values()) siblings.sort(byPosition)

  const tree = new Map<string, C>()
  const pending = [...(children.get(null) ?? [])].reverse()
  while (pending.length) {
    const category = pending.pop()!
    tree.set(category.id, category)
    const nested = children.get(category.id)
    if (nested) pending.push(...[...nested].reverse())
  }

  const available = new Map<string, I>()
  const placements = new Map<string, { id: string; position: number }[]>()
  for (const item of items) {
    const visible = item.placements.filter(p => tree.has(p.categoryId))
    if (!visible.length) continue
    available.set(item.id, { ...item, placements: visible })
    for (const placement of visible) {
      const rows = placements.get(placement.categoryId) ?? []
      rows.push({ id: item.id, position: placement.position })
      placements.set(placement.categoryId, rows)
    }
  }
  for (const rows of placements.values()) rows.sort(byPosition)

  function select(selection?: Selection) {
    const direct = new Set(selection?.priceItemIds)
    const ids = new Set(direct)
    const branches = new Set<string>()
    const stack = selection ? [...selection.priceCategoryIds].reverse() : [...tree.keys()].reverse()
    while (stack.length) {
      const id = stack.pop()!
      if (!tree.has(id) || branches.has(id)) continue
      branches.add(id)
      for (const row of placements.get(id) ?? []) ids.add(row.id)
      const nested = children.get(id)
      if (nested) for (let i = nested.length - 1; i >= 0; i--) stack.push(nested[i].id)
    }

    // A selected branch must not drag unrelated categories along when an
    // item has multiple placements. Direct items keep all visible placements.
    const result: I[] = []
    for (const id of ids) {
      const item = available.get(id)
      if (!item) continue
      result.push(!selection || direct.has(id) ? item : {
        ...item, placements: item.placements.filter(p => branches.has(p.categoryId)),
      })
    }
    return result
  }

  function list(selection?: Selection) {
    const items = select(selection)
    const used = new Set<string>()
    for (const item of items) {
      for (const placement of item.placements) {
        let category = tree.get(placement.categoryId)
        while (category && !used.has(category.id)) {
          used.add(category.id)
          category = category.parentId ? tree.get(category.parentId) : undefined
        }
      }
    }
    return { categories: [...tree.values()].filter(c => used.has(c.id)), items }
  }

  return { select, list, categories: [...tree.values()] }
}
