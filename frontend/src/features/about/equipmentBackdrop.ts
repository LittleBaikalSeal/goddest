import type { DrawBackdrop } from '../../shared/ui/glass/glassLens'

// The two neighbouring scenes overlap during the carousel crossfade.
export const drawEquipmentBackdrop: DrawBackdrop = (ctx, source) => {
  const images = source.querySelectorAll<HTMLImageElement>('.about-equipment-scene, .about-machine img')
  for (const image of images) {
    if (!image.complete || !image.naturalWidth) continue
    const slide = image.closest<HTMLElement>('.about-carousel-slide')
    const opacity = slide ? Number(slide.style.opacity) : 1
    if (!opacity) continue
    const box = image.getBoundingClientRect()
    ctx.save()
    ctx.globalAlpha = opacity
    ctx.drawImage(image, box.left, box.top, box.width, box.height)
    ctx.restore()
  }
}
