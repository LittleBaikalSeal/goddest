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
  oldAmount: null
  priceFrom: boolean
  homePosition: number | null
  cataloguePosition: number | null
  menuPosition: number | null
  menuCategories: { id: string; title: string }[]
  articleIds: string[]
  equipmentIds: string[]
  cardTitle: string
  summary: string
  description: string
  characteristics?: { name: string; value: string }[]
  details: { role?: 'question' | 'certificate'; title: string; paragraphs: string[] }[]
  cardImage: string | null
  heroImage: string | null
  pairedPortraits?: boolean
  defaultHero?: boolean
  composedHero?: boolean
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

export function showcase(services: Service[], position: 'homePosition' | 'cataloguePosition' | 'menuPosition') {
  return services
    .filter(s => s[position] != null)
    .sort((a, b) => (a[position] ?? 0) - (b[position] ?? 0) || a.id.localeCompare(b.id))
}

export function rubleAmount(amount: number) {
  const cents = String(amount % 100).padStart(2, '0')
  return (
    Math.floor(amount / 100)
      .toLocaleString('ru-RU')
      .replaceAll('\u00a0', ' ') +
    (cents === '00' ? '' : ',' + cents)
  )
}

export function rubles(amount: number | null) {
  return amount === null ? undefined : rubleAmount(amount) + ' ₽'
}

export function procedureTitle(service: Service) {
  return service.slug === 'acne' ? service.title : service.cardTitle || service.title
}

export function priceText(service: Pick<Service, 'amount' | 'priceFrom'>) {
  if (service.amount === null) return undefined
  return (service.priceFrom ? 'от ' : '') + rubles(service.amount)
}
