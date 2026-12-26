import { useRef, useState, type ReactNode } from 'react'
import { averageRating, type Review } from '../data'
import { usePublishedReviews } from '../usePublishedReviews'
import { ReviewCard, ReviewStars } from './ReviewCard'
import { ReviewsDialog } from './ReviewsDialog'
import { ReviewPhotoDialog } from './ReviewPhotoDialog'
import './SpecialistReviews.css'

const plural = new Intl.PluralRules('ru')

function reviewCount(count: number) {
  switch (plural.select(count)) {
    case 'one': return count + ' отзыв'
    case 'few': return count + ' отзыва'
    default: return count + ' отзывов'
  }
}

export function SpecialistReviews({ id }: { id: string }) {
  return <SpecialistReviewList>{reviews => reviews(id)}</SpecialistReviewList>
}

// Share one subscription across the entire catalogue.
export function SpecialistReviewList({ children }: {
  children: (render: (id: string) => ReactNode) => ReactNode
}) {
  const { items, error, retry } = usePublishedReviews()
  if (!items && error) return <>{children(() => null)}
    <button className="button-feedback" onClick={retry}>Повторить загрузку отзывов</button>
  </>
  return children(id => <SpecialistRating items={items} id={id} />)
}

export function SpecialistRating({ items, id }: { items: Review[] | null; id: string }) {
  const reviews = items?.filter(review => !review.isDemo && review.specialistIds.includes(id))
  return reviews?.length ? <LinkedRating key={id} reviews={reviews} /> : null
}

export function LinkedRating({ reviews, service = false }: {
  reviews: Review[]
  service?: boolean
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const photoDialog = useRef<HTMLDialogElement>(null)
  const [photo, setPhoto] = useState('')
  const [open, setOpen] = useState(false)
  const rounded = averageRating(reviews)
  if (!reviews.length) return null
  const demo = reviews.some(item => item.isDemo)
  const demoLabel = reviews.every(item => item.isDemo) ? 'Тестовые' : 'Есть тестовые'
  return <>
    <button className={service ? 'service-reviews' : 'specialist-reviews'} type="button"
      aria-haspopup="dialog"
      onClick={() => { setOpen(true); dialog.current?.showModal() }}>
      {rounded !== null && <span className="linked-rating"><span>{rounded.toLocaleString('ru', { minimumFractionDigits: 1 })}</span>
        <ReviewStars rating={rounded} />
      </span>}
      {demo && <span className="rating-demo">{demoLabel}</span>}
      <span className="specialist-review-count">{reviewCount(reviews.length)}</span>
    </button>
    <ReviewsDialog ref={dialog} title="Отзывы" onClose={() => setOpen(false)}>
      {open && <div className="reviews-list">
        {reviews.map(review => <ReviewCard key={review.id} review={review} full
          onOpenPhoto={url => { setPhoto(url); photoDialog.current?.showModal() }} />)}
      </div>}
    </ReviewsDialog>
    <ReviewPhotoDialog ref={photoDialog} src={photo} onClose={() => setPhoto('')} />
  </>
}
