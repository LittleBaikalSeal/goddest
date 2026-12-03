import { useEffect, useState } from 'react'
import type { Contact } from '../../../../shared/contacts.mjs'

export function useContacts() {
  const [contacts, setContacts] = useState<Contact[]>([])
  useEffect(() => {
    const controller = new AbortController()
    async function refresh() {
      if (document.hidden) return
      try {
        const response = await fetch('/api/contacts', { signal: controller.signal, cache: 'no-store' })
        if (!response.ok) return
        const rows = await response.json()
        if (!controller.signal.aborted && Array.isArray(rows)) setContacts(rows)
      } catch { /* Keep the last available contacts while offline. */ }
    }
    void refresh()
    document.addEventListener('visibilitychange', refresh)
    return () => { controller.abort(); document.removeEventListener('visibilitychange', refresh) }
  }, [])
  return contacts
}
