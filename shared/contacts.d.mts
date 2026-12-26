export type Contact = { id: string; address: string; phone: string; mapUrl: string }
export const defaultContacts: Contact[]

export type BranchHours = Record<string, [string, string][]>
export type BranchFields = Omit<Contact, 'id'> & {
  extraPhones: string[]
  maxUrl: string | null
  telegramUrl: string | null
  whatsappUrl: string | null
  slug: string
  name: string | null
  position: number
  mapOid: string | null
  latitude: number | null
  longitude: number | null
  timezone: 'Europe/Ulyanovsk'
  hours: BranchHours | null
  directions: { title: string; text: string }[]
  entrance: string | null
}
export type Branch = BranchFields & {
  id: string
  interiorPhotos: { id: string; width: number; height: number; mime: string; url: string }[]
}
export type AdminBranch = Branch & {
  revision: string
  status: 'draft' | 'published' | 'hidden'
  slugLocked: boolean
  publishedAt: string | null
}
