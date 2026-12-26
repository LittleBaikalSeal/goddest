import { createContext, useContext, useEffect, useState } from 'react'
import type { Branch } from '../../../../shared/contacts.mjs'
import { validHours } from './hours'
import { fetchList } from '../../shared/api/fetchList'
import { isHttpUrl, isRecord, isText } from '../../shared/api/validation'

function isBranch(value: unknown): value is Branch {
  if (!isRecord(value) || !isText(value.id) || !isText(value.slug) || !isText(value.address) ||
      !isHttpUrl(value.mapUrl) || !isText(value.phone) || !/^\+?[\d ()-]+$/.test(value.phone)) return false
  if (value.extraPhones !== undefined && (!Array.isArray(value.extraPhones) ||
    !value.extraPhones.every(phone => isText(phone) && /^\+?[\d ()-]+$/.test(phone)))) return false
  for (const url of [value.maxUrl, value.telegramUrl, value.whatsappUrl]) {
    if (url != null && (!isHttpUrl(url) || !url.startsWith('https://'))) return false
  }
  const hours = value.hours
  return (hours === null || (isRecord(hours) && [1,2,3,4,5,6,7].every(i => {
    const day = hours[i]
    return Array.isArray(day) && day.every(pair => Array.isArray(pair) && pair.length === 2 && pair.every(isText))
  }))) && Array.isArray(value.directions) && value.directions.every(d => isRecord(d) && isText(d.title) && isText(d.text))
    && Array.isArray(value.interiorPhotos) && value.interiorPhotos.every(photo =>
      isRecord(photo) && isText(photo.url) && photo.url.startsWith('/api/v1/media/branches/'))
}

// The contact page and footer must reflect the same successful refresh.
export const ContactsContext = createContext<Branch[]>([])

export function useContacts() {
  return useContext(ContactsContext)
}

export function usePublishedContacts() {
  const [contacts, setContacts] = useState<Branch[]>([])
  useEffect(() => {
    let controller: AbortController | undefined
    async function refresh() {
      if (document.hidden) return
      controller?.abort()
      controller = new AbortController()
      const { signal } = controller
      try {
        const rows = await fetchList('/api/v1/branches', signal, isBranch)
        if (!signal.aborted) {
          setContacts(rows.map(row => row.hours && !validHours(row.hours) ? { ...row, hours: null } : row))
        }
      } catch { /* Keep the last available contacts while offline. */ }
    }
    void refresh()
    document.addEventListener('visibilitychange', refresh)
    return () => {
      controller?.abort()
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [])
  return contacts
}
