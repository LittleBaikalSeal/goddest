import type { Category, Service } from '../../services'
import type { Version } from '../content'
import { nextPosition, type Selection } from '../prices/model'

type Item = Selection & Omit<Service, 'heroImage' | 'cardImage'> & { heroImageId: string | null; cardImageId: string | null }
export type Row = Version & (Item | Category)
export type Data = {
  services: (Item & Version)[]
  'service-categories': (Category & Version)[]
}
export const errorText = (e: unknown) => (e instanceof Error ? e.message : 'Не удалось сохранить.')

export type Tab = keyof Data

export function catalogueFields(form: FormData, tab: Tab, data: Data, saved: Row | undefined, draft: {
  selection: Selection
  category: string
  photo: string | null
  hero: string | null
  characteristics?: Service['characteristics']
  details: { role?: 'question' | 'certificate'; title: string; text: string }[]
}) {
  const value = (key: string) => String(form.get(key) ?? '').trim()

  const common = { title: value('title'), position: saved?.position ?? nextPosition(data[tab]) }
  if (tab === 'services') {
    const { category, photo, hero, details } = draft
    // FormData follows the global staff list. Keep the existing service-specific order.
    const checked = new Set(form.getAll('people').map(String))
    const retained = saved && 'specialistIds' in saved ? saved.specialistIds.filter(id => checked.delete(id)) : []
    return {
      ...common,
      categoryId: category,
      cardTitle: value('cardTitle'),
      summary: value('summary'),
      description: value('description'),
      cardImageId: photo,
      heroImageId: hero,
      characteristics: draft.characteristics,
      details: details.map((d) => ({ role: d.role, title: d.title, paragraphs: d.text.trim().split(/\n\s*\n/) })),
      specialistIds: [...retained, ...checked],
      equipmentIds: form.getAll('equipment'),
      ...draft.selection,
      homePosition: form.has('home') ? Number(value('homePosition')) : null,
      cataloguePosition: form.has('catalogue') ? Number(value('cataloguePosition')) : null,
      menuPosition: form.has('menu') ? Number(value('menuPosition')) : null,
      medicalCode: value('code'),
    }
  }

  return { ...common, parentId: value('parent') || null }
}
