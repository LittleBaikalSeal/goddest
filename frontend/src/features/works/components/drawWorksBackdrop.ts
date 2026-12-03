import { drawFigureBackdrop, type DrawBackdrop } from '../../../shared/ui/glass/glassLens'

export const drawWorksBackdrop: DrawBackdrop = (ctx, source, bounds) => {
  drawFigureBackdrop(ctx, source, bounds)
  const frame = source.parentElement
  if (!frame) return
  const box = frame.getBoundingClientRect()
  for (const [side, pseudo] of [['left', '::before'], ['right', '::after']] as const) {
    const style = getComputedStyle(frame, pseudo)
    if (style.content === 'none') continue
    const width = parseFloat(style.width)
    if (!width) continue
    const edge = side === 'left' ? box.left : box.right
    const inside = side === 'left' ? edge + width : edge - width
    const fog = ctx.createLinearGradient(edge, 0, inside, 0)
    fog.addColorStop(.0763, 'rgba(240,241,243,.82)')
    fog.addColorStop(1, 'rgba(240,241,243,0)')
    ctx.fillStyle = fog
    ctx.fillRect(Math.min(edge, inside), box.top, width, box.height)
  }
}
