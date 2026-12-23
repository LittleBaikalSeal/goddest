import { useEffect, useState } from 'react'

export type Category = { id: string; title: string; position: number; parentId: string | null }
export type Service = {
  id: string
  slug: string
  title: string
  position: number
  categoryId: string
  medicalCode: string
  amount: number | null
  oldAmount: number | null
  cardTitle: string
  summary: string
  description: string
  characteristics?: { name: string; value: string }[]
  details: { title: string; paragraphs: string[] }[]
  cardImage: string | null
  heroImage: string | null
  pairedPortraits?: boolean
  defaultHero?: boolean
  specialistIds: string[]
  branchIds: string[]
}
export type Catalogue = {
  services: Service[]
  'service-categories': Category[]
}

// Routes are full page loads. Share one snapshot between the page, carousel and footer.
let snapshot: Promise<Catalogue> | undefined
export function getCatalogue() {
  snapshot ??= fetch('/api/v1/catalogue')
    .then(async (response) => {
      if (!response.ok) throw new Error('Не удалось загрузить каталог')
      return (await response.json()) as Catalogue
    })
    .catch((error) => {
      snapshot = undefined
      throw error
    })
  return snapshot
}

export function useCatalogue() {
  const [catalogue, setCatalogue] = useState<Catalogue>({ services: [], 'service-categories': [] })
  useEffect(() => {
    let active = true
    void getCatalogue()
      .then((data) => {
        if (active) setCatalogue(data)
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [])
  return catalogue
}

export function useServices() {
  return useCatalogue().services
}

export function rubles(amount: number | null) {
  if (amount === null) return undefined
  const cents = String(amount % 100).padStart(2, '0')
  return (
    Math.floor(amount / 100)
      .toLocaleString('ru-RU')
      .replaceAll('\u00a0', ' ') +
    (cents === '00' ? '' : ',' + cents) +
    ' ₽'
  )
}

export function priceText(service: Pick<Service, 'amount'>) {
  return rubles(service.amount)
}
