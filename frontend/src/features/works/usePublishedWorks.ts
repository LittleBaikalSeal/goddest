import { fetchList } from '../../shared/api/fetchList'
import { usePolling } from '../../shared/hooks/usePolling'
import type { Work } from './types'

function loadWorks(signal: AbortSignal) {
  return fetchList<Work>('/api/works', signal)
}

export function usePublishedWorks() {
  return usePolling(loadWorks, 15_000)
}
