import { useState } from 'react'
import { searchTerms } from '../../../../shared/search.mjs'

export function useCatalogueSearch(defaultCategory: string) {
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState<string>()
  const [scope, setScope] = useState('')
  const terms = searchTerms(query)
  const category = terms.length ? scope : selected ?? defaultCategory

  return {
    query, terms, category,
    setQuery(value: string) {
      setQuery(value)
      if (!value.trim()) setScope('')
    },
    setCategory(value: string) {
      if (terms.length) setScope(value === scope ? '' : value)
      else setSelected(value)
    },
  }
}
