import type { DrawBackdrop } from '../../../shared/ui/glass/glassLens'

// Both arrows sample the same stage in a single animation frame.
const frames = new WeakMap<HTMLElement, { time: number; cards: { card: HTMLElement; box: DOMRect }[] }>()

export const drawPromotionBackdrop: DrawBackdrop = (ctx, stage, bounds, frameTime) => {
  let frame = frames.get(stage)
  if (!frame || frame.time !== frameTime) {
    const cards = [...stage.querySelectorAll<HTMLElement>('.promo-card')]
      .filter(card => card.style.opacity !== '0')
      .sort((a, b) => Number(a.style.zIndex) - Number(b.style.zIndex))
      .map(card => ({ card, box: card.getBoundingClientRect() }))
    frame = { time: frameTime, cards }
    frames.set(stage, frame)
  }
  for (const { card, box } of frame.cards) {
    if (box.right < bounds.left - bounds.width || box.left > bounds.right + bounds.width || !box.width) continue
    const style = getComputedStyle(card)
    ctx.save()
    // Edge controls sample a small patch; approximate the perspective face by its projected bounds.
    ctx.translate(box.x, box.y)
    ctx.scale(box.width / card.offsetWidth, box.height / card.offsetHeight)
    ctx.beginPath()
    ctx.roundRect(0, 0, card.offsetWidth, card.offsetHeight, parseFloat(style.borderTopLeftRadius))
    ctx.clip()
    ctx.globalAlpha = Number(style.opacity)
    ctx.fillStyle = style.backgroundColor
    ctx.fillRect(0, 0, card.offsetWidth, card.offsetHeight)
    const image = card.querySelector<HTMLImageElement>('.promo-art')
    if (image?.complete && image.naturalWidth) {
      const photo = getComputedStyle(image)
      const [originX, originY] = photo.transformOrigin.split(' ').map(parseFloat)
      const matrix = new DOMMatrix(photo.transform)
      ctx.save()
      ctx.translate(image.offsetLeft + originX, image.offsetTop + originY)
      ctx.transform(matrix.a, matrix.b, matrix.c, matrix.d, matrix.e, matrix.f)
      ctx.drawImage(image, -originX, -originY, image.offsetWidth, image.offsetHeight)
      ctx.restore()
    }
    const fade = getComputedStyle(card, '::before')
    const start = parseFloat(fade.top)
    const shade = ctx.createLinearGradient(0, start, 0, start + (card.offsetHeight - start) * .92368)
    shade.addColorStop(0, 'transparent')
    shade.addColorStop(1, style.getPropertyValue('--fade').trim())
    ctx.fillStyle = shade
    ctx.fillRect(0, start, card.offsetWidth, card.offsetHeight - start)
    if (card.dataset.position !== 'center') {
      const right = card.dataset.position === 'right'
      const shadow = ctx.createLinearGradient(right ? card.offsetWidth : 0, 0, right ? 0 : card.offsetWidth, 0)
      shadow.addColorStop(.07, 'transparent')
      shadow.addColorStop(.93, '#00000038')
      ctx.fillStyle = shadow
      ctx.fillRect(0, 0, card.offsetWidth, card.offsetHeight)
    }
    ctx.restore()
  }
}
