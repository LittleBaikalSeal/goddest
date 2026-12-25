import acne from '../../shared/assets/acne-treatment.webp'
import consultation from './assets/consultation-alternate.webp'
import contour from './assets/contour.webp'
import trichology from './assets/trichology.webp'

type Artwork = {
  image: string
  frame: readonly [left: number, top: number, width: number, height: number]
  crop?: readonly [left: number, top: number, width: number, height: number]
  rotation?: number
  mirror?: boolean
  softEdge?: boolean
}

export type CatalogueSlide = {
  id?: string
  title: string
  description?: string
  photo?: string
  pairedPortraits?: boolean
  price?: string
  code?: string
  artwork?: readonly Artwork[]
}

// Frames relative to the 1920 × 775 carousel. These keys affect only the artwork.
export function slideArtwork(slug: string, image: string | null): Artwork[] | undefined {
  // Demo service, Figma 5138:83781. The source layer is rotated before mirroring.
  if (slug === '42ebfe3e-54d8-4c43-87e3-fbe32e53e909')
    return [{
      image: image || contour, frame: [709, -142, 929, 916], crop: [-26.02, 24.08, 98.66, 100.06],
      rotation: -19.65, mirror: true, softEdge: true,
    }]
  if (image === null) return
  if (slug === 'acne') return [{ image, frame: [592, 64, 1262, 705] }]
  if (slug === 'trichology')
    return [{ image, frame: [636, 1, 1170, 773], crop: [-4.64, 0, 104.64, 100], mirror: true }]
}

// Source data for the one-time import.
const consultationDetails = {
  title: 'Интегративная консультация',
  code: 'B01.008.003',
  price: '6 000 ₽',
  href: '/services/integrative',
}

export const catalogueSlides = [
  consultationDetails,
  {
    ...consultationDetails,
    artwork: [{ image: consultation }],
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
