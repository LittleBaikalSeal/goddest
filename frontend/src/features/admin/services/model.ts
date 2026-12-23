import type { Category, Service } from '../../services'
import { money, type Version } from '../content'

type Item = Omit<Service, 'heroImage' | 'cardImage'> & { heroImageId: string | null; cardImageId: string | null }
export type Row = Version & (Item | Category)
export type Data = {
  services: (Item & Version)[]
  'service-categories': (Category & Version)[]
}
export const errorText = (e: unknown) => (e instanceof Error ? e.message : 'Не удалось сохранить.')
const nextPosition = (rows: { position: number }[]) => Math.min(99999, Math.max(-1, ...rows.map((r) => r.position)) + 1)

export type Tab = keyof Data
export type ServiceRow = Data['services'][number]

export function priceFields(row: ServiceRow, value: string) {
  const amount = money(value, true)
  if (row.oldAmount !== null && (amount === null || amount >= row.oldAmount))
    throw new Error('Проверьте старую цену в карточке услуги.')
  const fields = Object.fromEntries(Object.entries(row).filter(
    ([key]) => !['id', 'revision', 'status', 'slug', 'branchIds', 'defaultHero', 'pairedPortraits'].includes(key),
  ))
  return { ...fields, amount }
}

export function catalogueFields(form: FormData, tab: Tab, data: Data, saved: Row | undefined, draft: {
  category: string
  photo: string | null
  hero: string | null
  characteristics?: Service['characteristics']
  details: { title: string; text: string }[]
}) {
  const value = (key: string) => String(form.get(key) ?? '').trim()

  const common = { title: value('title'), position: saved?.position ?? nextPosition(data[tab]) }
  if (tab === 'services') {
    const { category, photo, hero, details } = draft
    const amount = money(value('amount'), true),
      oldAmount = money(value('old'), true)
    if (oldAmount !== null && (amount === null || amount >= oldAmount))
      throw new Error('Старая цена должна быть выше текущей.')
    return {
      ...common,
      categoryId: category,
      cardTitle: value('cardTitle'),
      summary: value('summary'),
      description: value('description'),
      cardImageId: photo,
      heroImageId: hero,
      characteristics: draft.characteristics,
      details: details.map((d) => ({ title: d.title, paragraphs: d.text.trim().split(/\n\s*\n/) })),
      specialistIds: form.getAll('people'),
      amount,
      oldAmount,
      medicalCode: value('code'),
    }
  }

  return { ...common, parentId: value('parent') || null }
}
