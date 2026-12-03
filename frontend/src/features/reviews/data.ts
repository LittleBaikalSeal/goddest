import type { PublicReview } from '../../../../shared/reviews'
export type Review = PublicReview & { variant: 'text' | 'mixed' | 'video' }
export function reviewCard(review: PublicReview): Review {
  return { ...review, variant: review.video && !review.text && !review.photos?.length ? 'video' : review.video || review.photos?.length ? 'mixed' : 'text' }
}
