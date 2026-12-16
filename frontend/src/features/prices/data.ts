export type Price = readonly [title: string, value?: string, code?: string, oldPrice?: string]
export const consultationCode = 'B01.008.003'
const masks = { slug: 'masks', title: 'Все аппаратные и уходовые маски', price: '850 баллов' }
export const bonusServices = [
  masks,
  { slug: 'laser-biorevitalization', title: 'Лазерная биоревитализация', price: '1 700 баллов' },
  { slug: 'acne', title: 'Акне-терапия', price: '1 000 баллов' },
  { slug: 'anesthesia', title: 'Анестезия', price: '700 баллов' },
  masks,
  { slug: 'pressotherapy', title: 'Прессотерапия тела', price: '1 000 баллов' },
  { slug: 'laser-lipolysis', title: 'Лазерный липолиз', price: '1 500 баллов' },
  { slug: 'spa-capsule', title: 'Спа-капсула', price: '1 500 баллов' },
]

export const bonusPrices: Price[] = bonusServices.map(({ title, price }) => [title, price])
export const bonusLinks = new Map(bonusServices.map(({ title, slug }) => [title, '/loyalty/' + slug]))

const consultationPrices: Record<string, Price> = {
  'integrative': ['Интегративная лечебная консультация Якубовской М.М.', '6 000 ₽'],
  'online-integrative': ['Онлайн-интегративная лечебная консультация Якубовской М.М.', '5 000 ₽'],
  'expert': ['Интегративная лечебная консультация врача-косметолога-эксперта Бизяева Д.В., Красноярская Ю.С.', '3 500 ₽'],
  'cosmetologist-integrative': ['Интегративная лечебная консультация врача-косметолога', '2 500 ₽', 'B01.008.004'],
  'initial-yakubovskaya': ['Консультация первичная по косметологии Якубовской М.М.', '2 000 ₽'],
  'follow-up-yakubovskaya': ['Консультация повторная по косметологии Якубовской М.М.', '1 500 ₽'],
  'initial': ['Консультация первичная по косметологии врача-косметолога', '1 500 ₽'],
  'follow-up': ['Консультация повторная по косметологии врача-косметолога', '1 000 ₽'],
  'cosmetologist': ['Консультация косметолога', '500 ₽'],
  'massage': ['Консультация массажиста'],
}
export const consultationSlugs = Object.keys(consultationPrices)
export const consultations = Object.values(consultationPrices)

export const acnePrices: readonly Price[] = [
  consultationPrices.expert,
  ['Absolute Fusion Line, 60 мин', '4 750 ₽', 'А11.01.014'],
  ['Гигиеническая чистка Promoitaliya (Италия)', '4 500 ₽', 'A14.01.009'],
  ['Лечебная чистка III уровня Promoitaliya (Италия)', '6 000 ₽', 'A14.01.009', '8 500 ₽'],
]


export const priceCategories = [
  'Консультации', 'Контурная пластика', 'Биоревитализанты',
  'Плазмотерапия', 'Коллагенотерапия', 'Нити', 'Эпигенетика',
]
