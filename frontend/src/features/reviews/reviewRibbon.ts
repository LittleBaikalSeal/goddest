// Adjacent runs of the snake have independent clocks so one can stop for reading.
export const reviewColumns = [-422, 134, 690, 1246, 1802].map((left, index) => ({
  left,
  direction: index % 2 === 0 ? 'reverse' : 'normal',
  delay: -[0, 767, 272, 690, 136][index] / 32,
}))

// At least one full viewport per copy prevents blank gaps with a short approved list.
export function ribbonItems<T>(reviews: T[]): T[] {
  if (!reviews.length) return []
  return Array.from({ length: Math.max(5, reviews.length) }, (_, index) => reviews[index % reviews.length])
}
