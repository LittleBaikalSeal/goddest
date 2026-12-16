import type { DrawBackdrop } from '../../../shared/ui/glass/glassLens'

export const drawServiceBackdrop: DrawBackdrop = (ctx, stage, bounds) => {
  for (const card of stage.querySelectorAll<HTMLElement>('.service-card')) {
    const box = card.getBoundingClientRect()
    if (box.right < bounds.left - bounds.width || box.left > bounds.right + bounds.width) continue
    const image = card.querySelector<HTMLImageElement>('.service-photo img')
    if (!image?.complete || !image.naturalWidth || getComputedStyle(card).visibility === 'hidden') continue
    const photo = image.getBoundingClientRect()
    ctx.save()
    ctx.beginPath()
    ctx.roundRect(box.x, box.y, box.width, box.height, parseFloat(getComputedStyle(card).borderTopLeftRadius))
    ctx.clip()
    ctx.filter = getComputedStyle(image).filter
    ctx.drawImage(image, photo.x, photo.y, photo.width, photo.height)
    ctx.filter = 'none'
    const shade = ctx.createLinearGradient(0, box.top + box.height * .4685, 0, box.top + box.height * .9594)
    shade.addColorStop(0, 'transparent')
    shade.addColorStop(1, 'rgba(0,0,0,.66)')
    ctx.fillStyle = shade
    ctx.fillRect(box.x, box.y, box.width, box.height)
    ctx.restore()
  }
}
