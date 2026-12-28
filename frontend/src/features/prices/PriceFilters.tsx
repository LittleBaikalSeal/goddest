import { CategoryFilters } from '../../shared/ui/CategoryFilters'
import { CatalogueToolbar } from '../../shared/ui/CatalogueToolbar'
import type { PriceCategory } from './model'

type Props = {
  categories: PriceCategory[]
  category: string
  showAll: boolean
  query: string
  onQuery: (value: string) => void
  onCategory: (id: string) => void
}

export function PriceFilters({ categories, category, query, showAll, onQuery, onCategory }: Props) {
  const roots = categories.filter(c => !c.parentId)
  const names = new Map(roots.map(item => [item.id, item.title]))
  const ids = [...names.keys()]
  const single = ids.length === 1
  return <CatalogueToolbar label="Найти услугу в прайсе" query={query} onChange={onQuery}>
    <CategoryFilters label="Категории услуг" categories={showAll && ids.length > 1 ? ['', ...ids] : ids}
      getLabel={id => names.get(id) ?? 'Все'} active={single ? ids[0] : category}
      onChange={id => onCategory(single ? category : id)} />
  </CatalogueToolbar>
}
