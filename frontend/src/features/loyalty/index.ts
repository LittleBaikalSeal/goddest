export type Program = {
  title: string
  description: string
  image: string | null
  cards: { name: string; condition: string; cashback: string }[]
  details: { title: string; text: string }[]
  referral: {
    registrationTitle?: string
    registrationTerms?: string
    period: string
    label: string
    title: string
    text: string
  }
}

export type BonusOffer = {
  id: string
  slug: string
  title: string
  image: string | null
  medicalCode: string
  points: number
  description: string
  conditions: string | null
  position: number
}

export type Loyalty = { program: Program; offers: BonusOffer[] }

export function formatPoints(points: number) {
  const end = points % 10
  const word = points % 100 >= 11 && points % 100 <= 14 ? 'баллов'
    : end === 1 ? 'балл' : end >= 2 && end <= 4 ? 'балла' : 'баллов'
  return String(points).replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + ' ' + word
}

async function read<T>(path: string): Promise<T | undefined> {
  const response = await fetch('/api/v1/loyalty' + path)
  if (response.status === 404) return
  if (!response.ok) throw new Error('Не удалось загрузить программу лояльности')
  return response.json()
}

export const getLoyalty = () => read<Loyalty>('')
export const getBonusOffer = (slug: string) => read<BonusOffer>('/offers/' + encodeURIComponent(slug))
