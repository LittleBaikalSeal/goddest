// Adjacent runs of the snake have independent clocks so one can stop for reading.
export const reviewColumns = [-422, 134, 690, 1246, 1802].map((left, index) => ({
  left,
  direction: index % 2 === 0 ? 'reverse' : 'normal',
  delay: -[0, 767, 272, 690, 136][index] / 32,
}))

// At least one full viewport per copy prevents blank gaps with a short approved list.
export function ribbonItems<T>(reviews: T[]): T[] {
  if (!reviews.length) return []
  return Array.from({ length: Math.max(5, Math.min(10, reviews.length)) }, (_, index) => reviews[index % reviews.length])
}

type RibbonCard = { variant: string }

export function ribbonDuration(items: RibbonCard[], reviews: RibbonCard[], homeDesktop: boolean) {
  if (homeDesktop) return items.length * (409 + 16) / 32

  const height = (cards: RibbonCard[], textHeight: number) => cards.reduce((sum, card) =>
    sum + (card.variant === 'video' ? 377 : textHeight) + 16, 0)

  // The original clock outside desktop home used 256px for a 288px card.
  // Preserve its actual speed even if the sample has a different share of videos.
  if (reviews.length <= items.length) return height(items, 256) / 32
  const originalDuration = height(reviews, 256) / 32
  return originalDuration * height(items, 288) / height(reviews, 288)
}

// Split the unique selection before making the second (seam) copy.
// Keep two cards per track where possible, and the original up/down order.
export function serviceColumns<T>(reviews: T[]) {
  const count = Math.min(3, Math.max(1, Math.floor(reviews.length / 2)))
  return Array.from({ length: count }, (_, index) => ({
    left: 690 + (index - (count - 1) / 2) * 556,
    direction: index % 2 ? 'reverse' : 'normal',
    delay: reviewColumns[index + 1].delay,
    cards: reviews.filter((_, i) => i % count === index),
  }))
}
