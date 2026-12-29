import { isPageVideo, type PageVideo } from '../../shared/api/pageVideos'
import { useEffect, useState } from 'react'

export type Service = {
  id: string
  slug: string
  title: string
  position: number
  medicalCode: string
  amount: number | null
  oldAmount: null
  priceFrom: boolean
  homePosition: number | null
  cataloguePosition: number | null
  catalogueTitle: string
  cataloguePriceItemId: string | null
  catalogueImage: string | null
  cataloguePairedPortraits: boolean
  catalogueAmount: number | null
  cataloguePriceFrom: boolean
  catalogueMedicalCode: string
  menuPosition: number | null
  menuCategories: { id: string; title: string }[]
  videos?: PageVideo[]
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
  redirects: { slug: string; targetSlug: string; priceItemId: string }[]
}

// Routes are full page loads. Share one snapshot between the page, carousel and footer.
let snapshot: Promise<Catalogue> | undefined
export function getCatalogue() {
  snapshot ??= fetch('/api/v1/catalogue')
    .then(async (response) => {
      if (!response.ok) throw new Error('Не удалось загрузить каталог')
      const data = (await response.json()) as Catalogue
      for (const service of data.services) {
        if (service.videos) service.videos = service.videos.filter(isPageVideo)
      }
      return data
    })
    .catch((error) => {
      snapshot = undefined
      throw error
    })
  return snapshot
}

export function useCatalogue() {
  const [catalogue, setCatalogue] = useState<Catalogue>({ services: [], redirects: [] })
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

export function procedureTitle(service: Pick<Service, 'slug' | 'cardTitle' | 'title'>) {
  return service.slug === 'acne' ? service.title : service.cardTitle || service.title
}

export function priceText(service: Pick<Service, 'amount' | 'priceFrom'>) {
  if (service.amount === null) return undefined
  return (service.priceFrom ? 'от ' : '') + rubles(service.amount)
}
