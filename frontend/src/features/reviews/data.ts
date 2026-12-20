import type { PublicReview } from '../../../../shared/reviews'
export type Review = PublicReview & { variant: 'text' | 'mixed' | 'video'; previewLimit?: number }
export function reviewCard(review: PublicReview, multiplePreviews = false): Review {
  const video = review.video && (multiplePreviews || (!review.text && !review.photos?.length))
  return { ...review, previewLimit: multiplePreviews ? 3 : 1, variant: video ? 'video' : review.video || review.photos?.length ? 'mixed' : 'text' }
}

export function pinnedFirst(a: PublicReview, b: PublicReview) {
  return (a.pinPosition ?? 4) - (b.pinPosition ?? 4)
}
