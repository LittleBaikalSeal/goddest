import team from './assets/hero.webp'
import educationTree from './assets/education-tree.webp'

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

export const teamArtwork: Artwork = { src: team, frame: [0, 0, 1920, 819] }
export const educationArtwork: Artwork = { src: educationTree, frame: [307, 271, 560, 567], crop: 'translate(0.016%, -6.649%) matrix(0.9998, 0, 0, 1.3154, 0, 0)' }
