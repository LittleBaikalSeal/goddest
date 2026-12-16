import type { DrawBackdrop } from '../../../shared/ui/glass/glassLens'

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
    if (getComputedStyle(image).objectFit === 'cover') {
      const scale = Math.max(photo.width / image.naturalWidth, photo.height / image.naturalHeight)
      const width = image.naturalWidth * scale, height = image.naturalHeight * scale
      ctx.drawImage(image, photo.left + (photo.width - width) / 2, photo.top + (photo.height - height) / 2, width, height)
    } else ctx.drawImage(image, photo.left, photo.top, photo.width, photo.height)
    ctx.fillStyle = card.dataset.active === 'false' ? '#0000007a' : '#00000026'
    ctx.fillRect(box.left, box.top, box.width, box.height)
    ctx.restore()
  }
}
