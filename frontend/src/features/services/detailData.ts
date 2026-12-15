import acne from './assets/acne.webp'
import injections from './assets/injections.webp'
import aesthetics from './assets/aesthetics.webp'
import hardware from './assets/hardware.webp'
import removal from './assets/removal.webp'

export const serviceDetails = {
  acne: { title: 'Лечение акне', image: acne, price: '6 000 ₽' },
  injections: { title: 'Инъекционная косметология', image: injections, price: '3 500 ₽' },
  aesthetics: { title: 'Эстетическая косметология', image: aesthetics, price: '3 500 ₽' },
  hardware: { title: 'Аппаратная косметология', image: hardware },
  'skin-lesion-removal': { title: 'Удаление новообразований', image: removal },
  trichology: { title: 'Трихолог', image: removal, price: '2 500 ₽' },
  'body-contouring': { title: 'Коррекция фигуры', image: removal, price: '1 600 ₽' },
  'hair-removal': { title: 'Удаление волос', image: removal, price: '1 100 ₽' },
  spa: { title: 'СПА-ПРОГРАММЫ в клинике «Богиня»', image: removal, price: '4 750 ₽' },
} satisfies Record<string, { title: string; image: string; price?: string }>

export type ServiceSlug = keyof typeof serviceDetails

export function getService(slug: string): { title: string; image: string; price?: string } | undefined {
  return Object.hasOwn(serviceDetails, slug) ? serviceDetails[slug as ServiceSlug] : undefined
}

export function serviceHref(title: string) {
  const match = Object.entries(serviceDetails).find(([, service]) => service.title === title)
  return match && '/services/' + match[0]
}

export const consultationInfo = [
  ['Об услуге', 'На консультации специалист обсудит ваши пожелания и составит индивидуальную программу ухода.'],
  ['Как работает?', 'Расскажите о своих целях, предыдущих процедурах и средствах, которыми пользуетесь. Вместе со специалистом вы сможете обсудить дальнейшие шаги.'],
  ['Показания', 'Консультация поможет выбрать подходящую услугу или пересмотреть текущую программу ухода.'],
]
