// Treat grouped thousands as a single number, without joining adjacent fields.
export function searchText(...fields) {
  return fields.join('\n').toLowerCase().replaceAll('ё', 'е')
    .replace(/(\d)[ \t\u00a0\u202f]+(?=\d{3}(?!\d))/g, '$1')
}

export function searchTerms(query) {
  const text = searchText(query).trim()
  return text ? [...new Set(text.split(/\s+/))] : []
}

export function matchesSearch(text, terms) {
  return terms.every(term => text.includes(term))
}
