import { useEffect, useState } from 'react'
import type { Work } from './types'

export function usePublishedWorks() {
  const [items, setItems] = useState<Work[] | null>(null)
  const [error, setError] = useState(false)

  useEffect(() => {
    const controller = new AbortController()
    let pending = false

    async function refresh() {
      if (pending || document.hidden) return
      pending = true
      try {
        const response = await fetch('/api/works', { signal: controller.signal, cache: 'no-store' })
        if (!response.ok) throw new Error()
        const data: Work[] = await response.json()
        if (!Array.isArray(data)) throw new Error()
        if (!controller.signal.aborted) {
          setItems(data)
          setError(false)
        }
      } catch {
        if (!controller.signal.aborted) setError(true)
      } finally {
        pending = false
      }
    }

    void refresh()
    const timer = window.setInterval(refresh, 15000)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      controller.abort()
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [])

  return { items, error }
}
