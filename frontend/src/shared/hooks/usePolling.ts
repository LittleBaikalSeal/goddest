import { useEffect, useState } from 'react'

// Keep load stable between renders. A new attempt restarts the timer and cancels the previous request.
export function usePolling<T>(load: (signal: AbortSignal) => Promise<T>, intervalMs: number, attempt = 0) {
  const [items, setItems] = useState<T | null>(null)
  const [error, setError] = useState(false)

  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    let pending = false

    async function refresh() {
      if (pending || document.hidden || signal.aborted) return
      pending = true
      try {
        const data = await load(signal)
        if (!signal.aborted) {
          setItems(data)
          setError(false)
        }
      } catch {
        if (!signal.aborted) setError(true)
      } finally {
        pending = false
      }
    }

    void refresh()
    const timer = window.setInterval(refresh, intervalMs)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      controller.abort()
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [load, intervalMs, attempt])

  return { items, error }
}
