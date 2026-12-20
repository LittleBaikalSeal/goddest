import acne from '../../shared/assets/acne-treatment.webp'
import consultation from './assets/consultation-alternate.webp'
import trichology from './assets/trichology.webp'

type Artwork = {
  image: string
  frame: readonly [left: number, top: number, width: number, height: number]
  crop?: readonly [left: number, top: number, width: number, height: number]
  rotation?: number
  mirror?: boolean
}

export type CatalogueSlide = {
  title: string
  description?: string
  photo?: string
  pairedPortraits?: boolean
  href?: string
  price?: string
  code?: string
  artwork?: readonly Artwork[]
}

export function slideArtwork(slug: string, image: string): Artwork[] | undefined {
  if (slug === 'integrative')
    return [
      { image, frame: [1306, 1, 566, 744], crop: [-134.99, 0, 235.36, 100] },
      { image, frame: [645, -16, 740, 761], crop: [-5.53, 0, 183.99, 100] },
    ]
  if (slug === 'acne') return [{ image, frame: [542, -15, 1412, 789] }]
  if (slug === 'trichology')
    return [{ image, frame: [649, -20, 1202, 794], crop: [-4.64, 0, 104.64, 100], mirror: true }]
}

export function detailArtwork(slug: string, image: string): Artwork[] | undefined {
  if (slug === 'acne') return slideArtwork(slug, image)
  // Figma 4932:35868 uses a different photograph and crop from the catalogue.
  if (slug === 'trichology') return [{
    image, frame: [622, -207, 1123, 1108], crop: [-26.011, 24.063, 98.655, 100],
    rotation: -19.639, mirror: true,
  }]
}

// Source data for the one-time import.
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
    artwork: slideArtwork('integrative', consultation),
  },
  {
    title: 'Лечение акне (угревой сыпи) на лице',
    code: 'B01.008.003',
    price: '2 750 ₽',
    href: '/services/acne',
    artwork: slideArtwork('acne', acne),
  },
  {
    title: 'Трихология',
    description: 'Консультации трихолога, Мезотерапия для волос, Плазмотерапия, Инвазивная карбокситерапия',
    code: 'B01.008.003',
    price: 'от 2 500 ₽',
    href: '/services/trichology',
    artwork: slideArtwork('trichology', trichology),
  },
]
