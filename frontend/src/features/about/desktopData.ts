import neodymium from './assets/equipment/neodymium.webp'
import neodymiumMobile from './assets/equipment/neodymium-mobile.webp'
import velashape from './assets/equipment/velashape.webp'
import aroma from './assets/equipment/aroma.webp'
import clion from './assets/equipment/clion.webp'
import candelaSingle from './assets/equipment/candela-single.webp'
import candela from './assets/equipment/candela.webp'
import cortexil from './assets/equipment/cortexil.webp'
import iplaser from './assets/equipment/iplaser.webp'
import rsl from './assets/equipment/rsl.webp'
import revixan from './assets/equipment/revixan.webp'
import spa from './assets/equipment/spa.webp'
import spectrum from './assets/equipment/spectrum.webp'
import inmode from './assets/equipment/inmode.webp'
import xingcet from './assets/equipment/xingcet.webp'
import pacer from './assets/equipment/pacer.webp'
import team from './assets/hero.webp'
import educationTree from './assets/education-tree.webp'
import care3 from './assets/product-3.webp'
import care4 from './assets/product-4.webp'
import care1 from './assets/product-1.webp'
import care2 from './assets/product-2.webp'
import diploma1 from './assets/diploma-1.webp'
import diploma2 from './assets/diploma-2.webp'
import diploma3 from './assets/diploma-3.webp'
import diploma4 from './assets/diploma-4.webp'
import diploma5 from './assets/diploma-5.webp'
import diploma6 from './assets/diploma-6.webp'
import diploma7 from './assets/diploma-7.webp'

export type Artwork = {
  src: string
  // Position and size in pixels on the desktop Figma artboard.
  frame: readonly [left: number, top: number, width: number, height: number]
  rotation?: number
  mirror?: boolean
  grayscale?: boolean
  opacity?: number
  crop?: string
}

export type Equipment = { title: string; scene: string; mobileScene?: string }

export const equipmentTags = ['Омоложение', 'Премиальность', 'Новинка']
export const equipmentDescription = 'Аппаратное омоложение и восстановление молодости кожи.'

// Each scene is the 1920 × 874 artwork layer with Figma's progressive blur.
export const equipment: readonly Equipment[] = [
  { title: 'Неодимовый лазер', scene: neodymium, mobileScene: neodymiumMobile },
  { title: 'VELASHAPE', scene: velashape },
  { title: 'АРОМА-ДУГА', scene: aroma },
  { title: 'КЛИОН ДОТ ЛАЗЕрная биоревитализация', scene: clion },
  { title: 'Александритовый лазер Candela', scene: candelaSingle },
  { title: 'Александритовый лазер Candela', scene: candela },
  { title: 'Cortexil prp', scene: cortexil },
  { title: 'Iplaser фотолечение', scene: iplaser },
  { title: 'RSL', scene: rsl },
  { title: 'Revixan Duo Light', scene: revixan },
  { title: 'СПА капсула', scene: spa },
  { title: 'KN SPECTRUM', scene: spectrum },
  { title: 'InMode / Lumecca', scene: inmode },
  { title: 'анализатор кожи лица XINGCET', scene: xingcet },
  { title: 'Pacer one', scene: pacer },
]

export const teamArtwork: Artwork = { src: team, frame: [-89, 0, 2034, 819], crop: 'translate(10.749%, 0%) matrix(0.78503, 0, 0, 1, 0, 0)' }
export const educationArtwork: Artwork = { src: educationTree, frame: [307, 271, 560, 567], crop: 'translate(0.016%, -6.649%) matrix(0.9998, 0, 0, 1.3154, 0, 0)' }

export const careArtwork: readonly Artwork[] = [
  { src: care3, frame: [1008, 270, 291, 850] },
  { src: care4, frame: [1452, 257, 302, 863] },
  { src: care1, frame: [122, 304, 273, 816] },
  { src: care2, frame: [565, 260, 279, 860] },
]

const previews = import.meta.glob<string>('./assets/diplomas/*.webp', { eager: true, import: 'default' })

export const diplomas = [
  { src: diploma1, width: 1970, height: 1385 },
  { src: diploma2, width: 2000, height: 1414 },
  { src: diploma3, width: 2000, height: 1414 },
  { src: diploma4, width: 2000, height: 1414 },
  { src: diploma5, width: 2000, height: 1414 },
  { src: diploma6, width: 2000, height: 1414 },
  { src: diploma7, width: 1840, height: 1414 },
].map(({ src, width, height }, index) => {
  const base = './assets/diplomas/diploma-' + (index + 1)
  return {
    original: src, width, height, src: previews[base + '-full.webp'],
    srcSet: [previews[base + '-900.webp'] + ' 900w', previews[base + '-1350.webp'] + ' 1350w',
      previews[base + '-full.webp'] + ' ' + width + 'w'].join(', '),
  }
})
