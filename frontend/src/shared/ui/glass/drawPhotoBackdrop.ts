import type { DrawBackdrop } from './glassLens'

// Match object-fit: cover, including percentage object-position offsets.
export function drawCover(ctx: CanvasRenderingContext2D, image: HTMLImageElement, box: DOMRect, position = '50% 50%') {
  const scale = Math.max(box.width / image.naturalWidth, box.height / image.naturalHeight)
  const width = image.naturalWidth * scale, height = image.naturalHeight * scale
  const [x, y] = position.split(' ').map(value => value.endsWith('%') ? parseFloat(value) / 100 : .5)
  ctx.drawImage(image, box.left + (box.width - width) * x, box.top + (box.height - height) * y, width, height)
}

export const drawVideoBackdrop: DrawBackdrop = (ctx, image) => {
  if (!(image instanceof HTMLImageElement) || !image.complete || !image.naturalWidth) return
  const style = getComputedStyle(image)
  ctx.save()
  ctx.filter = style.filter
  drawCover(ctx, image, image.getBoundingClientRect(), style.objectPosition)
  ctx.restore()
}
