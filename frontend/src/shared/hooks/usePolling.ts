import { useEffect, useState } from 'react'

// JSON arrays are ordered, but the order of object keys can vary between responses.
function sameJson(a: unknown, b: unknown): boolean {
  if (a === b) return true
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false
  if (Array.isArray(a)) return Array.isArray(b) && a.length === b.length && a.every((value, i) => sameJson(value, b[i]))
  if (Array.isArray(b)) return false
  const keys = Object.keys(a)
  return keys.length === Object.keys(b).length &&
    keys.every(key => Object.hasOwn(b, key) && sameJson(Reflect.get(a, key), Reflect.get(b, key)))
}

// Keep load stable between renders. A new attempt restarts the timer and cancels the previous request.
export function usePolling<T>(load: (signal: AbortSignal) => Promise<T>, intervalMs: number, attempt = 0) {
  const [items, setItems] = useState<T | null>(null)
  const [error, setError] = useState(false)

  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    let pending = false
    let previous: T | null = null

    async function refresh() {
      if (pending || document.hidden || signal.aborted) return
      pending = true
      try {
        const data = await load(signal)
        if (!signal.aborted) {
          if (sameJson(previous, data)) return
          previous = data
          setItems(data)
          setError(false)
        }
      } catch {
        previous = null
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
