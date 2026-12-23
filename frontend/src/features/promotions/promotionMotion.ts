// Centers and angles of the five visible positions on the desktop artboard.
const centers = [-717, -492, 0, 481, 717]
const angles = [67, 52, 0, -52, -67]

function interpolate(stops: number[], offset: number) {
  const index = Math.max(0, Math.min(3, Math.floor(offset) + 2))
  return stops[index] + (stops[index + 1] - stops[index]) * (offset + 2 - index)
}

// At the stacking-order change the inner edges must clear the centre line.
// Halfway between the two poses the card is 592em wide and rotated 26°.
const halfSpan = (658 + 526) / 4 * Math.cos(26 * Math.PI / 180)
const clearance = halfSpan - Math.min(-centers[1], centers[3]) / 2

export const promotionMotion = {
  // The active card changes at half steps and the window of six at whole steps.
  renderKey: (position: number) => Math.floor(position * 2),

  draw(deck: HTMLDivElement, position: number) {
    for (const card of deck.children) {
      if (!(card instanceof HTMLElement)) continue
      const offset = Number(card.dataset.index) - position
      // data-position changes halfway through the transition, before rotation reaches zero.
      card.toggleAttribute('data-settled', offset === 0)
      const distance = Math.abs(offset)
      const progress = Math.min(1, distance)
      const style = card.style
      const separation = distance < 1 ? clearance * Math.sin(Math.PI * offset) : 0
      style.setProperty('--promo-x', `${interpolate(centers, offset) + separation}em`)
      // The centre card overlaps the outline of the first action on its right neighbour.
      const rightNeighbour = Math.max(0, 1 - Math.abs(offset - 1))
      style.setProperty('--promo-right-neighbour', String(rightNeighbour))
      style.setProperty('--promo-angle', `${interpolate(angles, offset)}deg`)
      style.setProperty('--promo-facing', offset > 0 ? '-1' : '1')
      style.setProperty('--promo-offset', String(offset))
      style.setProperty('--promo-mobile-x', `${offset * 104}%`)
      style.setProperty('--promo-distance', String(progress))
      style.opacity = String(Math.min(1, Math.max(0, 3 - distance)))
      style.zIndex = String(100 - Math.floor(distance * 2))
    }
  },
}
