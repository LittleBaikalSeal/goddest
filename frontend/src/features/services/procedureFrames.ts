// Coordinates in the 1920 × 775 stage, used only for the corresponding Figma photo.
type Frame = [left: number, top: number, width: number, height: number, fadeHeight?: number]

const frames = new Map<string, Frame>([
  ['skin-diagnostics', [740, -21, 1194, 796, 192]],
  ['consultations', [797, 55, 1080, 720, 150]],
  ['injections', [919, -152, 762, 1072, 310]],
  ['pdrn', [797, 53, 1080, 682]],
  ['botulinum-therapy', [770, 19, 1134, 716]],
  ['42ebfe3e-54d8-4c43-87e3-fbe32e53e909', [886, -30, 901, 901, 150]],
  ['hardware', [810, -60, 1106, 817]],
  ['post-plastic-surgery', [771, 0, 1106, 757]],
  ['aesthetics', [742, -44, 1116, 817]],
  ['acne', [747, 100, 1141, 637, 310]],
  ['trichology', [810, -60, 1106, 817]],
  ['massage-ulyanovsk', [797, 15, 1080, 720, 150]],
  ['face-massage', [797, 15, 1080, 720, 150]],
  ['body-contouring', [810, 0, 1106, 757]],
  ['hardware-body-contouring', [797, 15, 1080, 720, 150]],
  ['hair-removal', [771, 0, 1106, 757]],
  ['spa', [797, 53, 1080, 682]],
])

// The previously published page shares the hero but keeps the original section order.
const legacyFrames = new Map<string, Frame>([
  ['skin-lesion-removal', [810, -60, 1106, 817]],
])

export function isServiceDesign(slug: string) {
  return frames.has(slug)
}

export function procedureFrame(slug: string) {
  return frames.get(slug) ?? legacyFrames.get(slug)
}
