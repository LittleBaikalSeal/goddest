import acne from '../../shared/assets/acne-treatment.webp'
import consultation from './assets/consultation-alternate.webp'
import trichology from './assets/trichology.webp'

type Artwork = {
  image: string
  frame: readonly [left: number, top: number, width: number, height: number]
  crop?: readonly [left: number, top: number, width: number, height: number]
  mirror?: boolean
}

export type CatalogueSlide = {
  title: string
  description?: string
  href?: string
  price?: string
  code?: string
  artwork?: readonly Artwork[]
}

const consultationDetails = {
  title: 'Интегративная консультация',
  code: 'B01.008.003',
  price: '6 000 ₽',
  href: '/services/integrative',
}

export const catalogueSlides: readonly CatalogueSlide[] = [
  consultationDetails,
  {
    ...consultationDetails,
    artwork: [
      { image: consultation, frame: [1306, 1, 566, 744], crop: [-134.99, 0, 235.36, 100] },
      { image: consultation, frame: [645, -16, 740, 761], crop: [-5.53, 0, 183.99, 100] },
    ],
  },
  {
    title: 'Лечение акне (угревой сыпи) на лице',
    code: 'B01.008.003',
    price: '2 750 ₽',
    href: '/services/acne',
    artwork: [{ image: acne, frame: [542, -15, 1412, 789] }],
  },
  {
    title: 'Трихология',
    description: 'Консультации трихолога, Мезотерапия для волос, Плазмотерапия, Инвазивная карбокситерапия',
    code: 'B01.008.003',
    price: 'от 2 500 ₽',
    href: '/services/trichology',
    artwork: [{ image: trichology, frame: [649, -20, 1202, 794], crop: [-4.64, 0, 104.64, 100], mirror: true }],
  },
]
