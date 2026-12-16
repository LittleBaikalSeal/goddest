import type { DrawBackdrop } from '../../../shared/ui/glass/glassLens'

function drawCover(ctx: CanvasRenderingContext2D, image: HTMLImageElement, box: DOMRect) {
  const scale = Math.max(box.width / image.naturalWidth, box.height / image.naturalHeight)
  const width = image.naturalWidth * scale, height = image.naturalHeight * scale
  ctx.drawImage(image, box.left + (box.width - width) / 2, box.top + (box.height - height) / 2, width, height)
}

export const drawVideoBackdrop: DrawBackdrop = (ctx, image) => {
  if (!(image instanceof HTMLImageElement) || !image.complete || !image.naturalWidth) return
  ctx.save()
  ctx.filter = getComputedStyle(image).filter
  drawCover(ctx, image, image.getBoundingClientRect())
  ctx.restore()
}

export const drawArticleBackdrop: DrawBackdrop = (ctx, source, bounds) => {
  const cards = (source.matches('[data-article-photo]') ? [source] : [...source.querySelectorAll<HTMLElement>('[data-article-photo]')])
    .sort((a, b) => Number(a.style.zIndex) - Number(b.style.zIndex))
  for (const card of cards) {
    const box = card.getBoundingClientRect()
    if (box.right < bounds.left - bounds.width || box.left > bounds.right + bounds.width) continue
    const image = card.querySelector<HTMLImageElement>('.article-photo')
    if (!image?.complete || !image.naturalWidth) continue
    const photo = image.getBoundingClientRect()
    ctx.save()
    ctx.beginPath()
    ctx.roundRect(box.left, box.top, box.width, box.height, Math.min(box.height / 2, 96 * box.width / card.offsetWidth))
    ctx.clip()
    if (getComputedStyle(image).objectFit === 'cover') drawCover(ctx, image, photo)
    else ctx.drawImage(image, photo.left, photo.top, photo.width, photo.height)
    ctx.fillStyle = card.dataset.active === 'false' ? '#0000007a' : '#00000026'
    ctx.fillRect(box.left, box.top, box.width, box.height)
    ctx.restore()
  }
}
