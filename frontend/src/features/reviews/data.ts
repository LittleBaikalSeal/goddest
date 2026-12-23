import type { PublicReview } from '../../../../shared/reviews'
export type Review = PublicReview & { variant: 'text' | 'mixed' | 'video'; previewLimit?: number }
export function reviewCard(review: PublicReview, multiplePreviews = false): Review {
  const video = review.video && (multiplePreviews || (!review.text && !review.photos?.length))
  return { ...review, previewLimit: multiplePreviews ? 3 : 1, variant: video ? 'video' : review.video || review.photos?.length ? 'mixed' : 'text' }
}

export function pinnedFirst(a: PublicReview, b: PublicReview) {
  return (a.pinPosition ?? 4) - (b.pinPosition ?? 4)
}

export function averageRating(reviews: readonly Pick<Review, 'rating'>[]) {
  if (!reviews.length) return null
  const total = reviews.reduce((sum, review) => sum + review.rating, 0)
  // Decimal ratings can land just below a half-tenth in binary (4.1 + 4.8).
  const mean = Number((total / reviews.length).toFixed(12))
  return Math.round(mean * 10) / 10
}
