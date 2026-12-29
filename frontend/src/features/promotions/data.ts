import { useEffect, useState } from 'react'
import { fetchList } from '../../shared/api/fetchList'
import { isRecord, isText } from '../../shared/api/validation'

export type Offer = {
  id: string
  slug: string
  title: string
  cardTitle: string | null
  description: string
  amount: number | null
  oldAmount: number | null
  startsOn: string
  expires: string | null
  image: string
  heroImage: string
  combined: boolean
  serviceIds: string[]
  hasServiceLinks: boolean
}

function isOffer(value: unknown): value is Offer {
  return isRecord(value) && isText(value.id) && isText(value.slug) && isText(value.title) &&
    (value.cardTitle === null || isText(value.cardTitle)) && typeof value.description === 'string' &&
    (value.amount === null || Number.isSafeInteger(value.amount)) &&
    (value.oldAmount === null || Number.isSafeInteger(value.oldAmount)) &&
    isText(value.startsOn) && (value.expires === null || isText(value.expires)) &&
    Array.isArray(value.serviceIds) && value.serviceIds.every(isText) && typeof value.hasServiceLinks === 'boolean' &&
    isText(value.image) && isText(value.heroImage) && typeof value.combined === 'boolean'
}

const url = '/api/v1/promotions'

export async function getOffer(slug: string): Promise<Offer | undefined> {
  const response = await fetch(url + '/' + encodeURIComponent(slug))
  if (response.status === 404) return
  const offer = response.ok && await response.json()
  if (!isOffer(offer)) throw new Error('Не удалось загрузить акцию.')
  return offer
}

export function usePromotions() {
  const [items, setItems] = useState<Offer[] | null>(null)
  const [error, setError] = useState(false)
  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    fetchList(url, signal, isOffer)
      .then(rows => { if (!signal.aborted) setItems(rows) })
      .catch(() => { if (!signal.aborted) setError(true) })
    return () => controller.abort()
  }, [])
  return { items, error }
}
