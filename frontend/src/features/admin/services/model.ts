import type { Placement } from '../pageVideos'
import type { Service } from '../../services'
import type { Version } from '../content'
import { nextPosition, type Selection } from '../prices/model'

export type Row = Selection & Version & Omit<Service, 'heroImage' | 'cardImage' | 'catalogueImage'
  | 'cataloguePairedPortraits' | 'catalogueAmount' | 'cataloguePriceFrom' | 'catalogueMedicalCode'> & {
  clips?: Placement[]
  heroImageId: string | null
  cardImageId: string | null
  catalogueImageId: string | null
}
export type Data = {
  services: Row[]
  workCategories: { id: string; title: string; position: number }[]
}
export const errorText = (e: unknown) => (e instanceof Error ? e.message : 'Не удалось сохранить.')

export function catalogueFields(form: FormData, data: Data, saved: Row | undefined, draft: {
  selection: Selection
  photo: string | null
  hero: string | null
  catalogueImage: string | null
  characteristics?: Service['characteristics']
  details: { role?: 'question' | 'certificate'; title: string; text: string }[]
}) {
  const value = (key: string) => String(form.get(key) ?? '').trim()
  // FormData follows the global staff list. Keep the existing service-specific order.
  const checked = new Set(form.getAll('people').map(String))
  const retained = saved ? saved.specialistIds.filter(id => checked.delete(id)) : []
  return {
    title: value('title'),
    position: saved?.position ?? nextPosition(data.services),
    cardTitle: value('cardTitle'),
    summary: value('summary'),
    description: value('description'),
    cardImageId: draft.photo,
    heroImageId: draft.hero,
    characteristics: draft.characteristics,
    details: draft.details.map((d) => ({ role: d.role, title: d.title, paragraphs: d.text.trim().split(/\n\s*\n/) })),
    specialistIds: [...retained, ...checked],
    equipmentIds: form.getAll('equipment'),
    ...draft.selection,
    homePosition: form.has('home') ? Number(value('homePosition')) : null,
    cataloguePosition: form.has('catalogue') ? Number(value('cataloguePosition')) : null,
    catalogueTitle: value('catalogueTitle'),
    catalogueImageId: draft.catalogueImage,
    cataloguePriceItemId: value('cataloguePriceItemId') || null,
    menuPosition: form.has('menu') ? Number(value('menuPosition')) : null,
    medicalCode: value('code'),
  }
}
