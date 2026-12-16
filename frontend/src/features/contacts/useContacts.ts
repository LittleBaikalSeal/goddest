import { useEffect, useState } from 'react'
import type { Contact } from '../../../../shared/contacts.mjs'
import { fetchList } from '../../shared/api/fetchList'

export function useContacts() {
  const [contacts, setContacts] = useState<Contact[]>([])
  useEffect(() => {
    const controller = new AbortController()
    async function refresh() {
      if (document.hidden) return
      try {
        const rows = await fetchList<Contact>('/api/contacts', controller.signal)
        if (!controller.signal.aborted) setContacts(rows)
      } catch { /* Keep the last available contacts while offline. */ }
    }
    void refresh()
    document.addEventListener('visibilitychange', refresh)
    return () => { controller.abort(); document.removeEventListener('visibilitychange', refresh) }
  }, [])
  return contacts
}
