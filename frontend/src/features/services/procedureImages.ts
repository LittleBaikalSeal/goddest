import acne from './assets/acne.webp'
import injections from './assets/injections.webp'
import aesthetics from './assets/aesthetics.webp'
import hardware from './assets/hardware.webp'
import removal from './assets/removal.webp'
import trichology from './assets/trichology-procedure.webp'
import body from './assets/body-contouring.webp'
import hair from './assets/hair-removal.webp'
import spa from './assets/spa-procedure.webp'

// Only the original catalogue illustrations have a matching Figma crop.
// An editor's replacement (including removal) always takes precedence.
const images = new Map([
  ['acne', acne],
  ['injections', injections],
  ['aesthetics', aesthetics],
  ['hardware', hardware],
  ['skin-lesion-removal', removal],
  ['trichology', trichology],
  ['body-contouring', body],
  ['hair-removal', hair],
  ['spa', spa],
])

export function procedureImage(slug: string) {
  return images.get(slug)
}
