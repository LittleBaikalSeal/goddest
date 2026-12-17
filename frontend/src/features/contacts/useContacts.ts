import { useEffect, useState } from 'react'
import type { Contact } from '../../../../shared/contacts.mjs'
import { fetchList } from '../../shared/api/fetchList'
import { isHttpUrl, isRecord, isText } from '../../shared/api/validation'

function isContact(value: unknown): value is Contact {
  return isRecord(value) && isText(value.id) && isText(value.address) && isHttpUrl(value.mapUrl) &&
    isText(value.phone) && /^\+?[\d ()-]+$/.test(value.phone) && /^\d{5,15}$/.test(value.phone.replace(/\D/g, ''))
}

export function useContacts() {
  const [contacts, setContacts] = useState<Contact[]>([])
  useEffect(() => {
    const controller = new AbortController()
    async function refresh() {
      if (document.hidden) return
      try {
        const rows = await fetchList('/api/contacts', controller.signal, isContact)
        if (!controller.signal.aborted) setContacts(rows)
      } catch { /* Keep the last available contacts while offline. */ }
    }
    void refresh()
    document.addEventListener('visibilitychange', refresh)
    return () => { controller.abort(); document.removeEventListener('visibilitychange', refresh) }
  }, [])
  return contacts
}
