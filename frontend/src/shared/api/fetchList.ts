export async function fetchList<T extends { id: string }>(
  url: string, signal: AbortSignal, isItem: (value: unknown) => value is T,
): Promise<T[]> {
  // Finish before the shortest polling interval (15 s), including the response body.
  const response = await fetch(url, {
    signal: AbortSignal.any([signal, AbortSignal.timeout(10_000)]), cache: 'no-store',
  })
  if (!response.ok) throw new Error(`HTTP ${response.status}`)
  const responseData: unknown = await response.json()
  const data = responseData && typeof responseData === 'object' && 'items' in responseData ? responseData.items : responseData
  if (!Array.isArray(data) || !data.every(isItem) || new Set(data.map(item => item.id)).size !== data.length) {
    throw new Error('Invalid list response')
  }
  return data
}
