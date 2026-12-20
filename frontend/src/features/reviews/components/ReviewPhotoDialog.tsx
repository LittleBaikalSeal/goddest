import type { Ref } from 'react'

type ReviewPhotoDialogProps = {
  ref: Ref<HTMLDialogElement>
  src?: string
  alt?: string
  ribbon?: boolean
  onClose: () => void
}

export function ReviewPhotoDialog({ ref, src, alt = 'Фото отзыва', ribbon, onClose }: ReviewPhotoDialogProps) {
  return (
    <dialog ref={ref} className="review-photo-dialog" aria-label="Фото отзыва" onClose={onClose}
      onClick={ribbon ? event => { if (event.target === event.currentTarget) event.currentTarget.close() } : undefined}>
      <div className="reviews-dialog-header">
        <span>Фото отзыва</span>
        <form method="dialog"><button className="button-feedback button-feedback-light" type={ribbon ? "submit" : undefined} autoFocus={ribbon}>Закрыть фото</button></form>
      </div>
      {src && <img src={src} alt={alt} />}
    </dialog>
  )
}
