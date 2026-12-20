export function searchText(...fields: (string | null | undefined)[]): string
export function searchTerms(query: string): string[]
export function matchesSearch(text: string, terms: readonly string[]): boolean
