import type { PublicReview } from '../../../../shared/reviews'
export type PublishedReview = Omit<PublicReview, 'rating'> & { rating: number | null }
export type Review = PublishedReview & { variant: 'text' | 'mixed' | 'video'; previewLimit?: number }
export function reviewCard(review: PublishedReview, multiplePreviews = false): Review {
  const video = review.video && (multiplePreviews || (!review.text && !review.photos?.length))
  return { ...review, previewLimit: multiplePreviews ? 3 : 1, variant: video ? 'video' : review.video || review.photos?.length ? 'mixed' : 'text' }
}

export function pinnedFirst(a: PublishedReview, b: PublishedReview) {
  return (a.pinPosition ?? 4) - (b.pinPosition ?? 4)
}

export function averageRating(reviews: readonly Pick<Review, 'rating'>[]) {
  let total = 0
  let rated = 0
  for (const review of reviews) {
    if (review.rating === null) continue
    total += review.rating
    rated++
  }
  if (!rated) return null
  // Decimal ratings can land just below a half-tenth in binary (4.1 + 4.8).
  const mean = Number((total / rated).toFixed(12))
  return Math.round(mean * 10) / 10
}
