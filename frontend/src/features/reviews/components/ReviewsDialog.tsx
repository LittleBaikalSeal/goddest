import { useId, type ReactNode, type Ref } from 'react'

type ReviewsDialogProps = {
  ref: Ref<HTMLDialogElement>
  title: string
  onClose: () => void
  children: ReactNode
}

export function ReviewsDialog({ ref, title, onClose, children }: ReviewsDialogProps) {
  const heading = useId()
  return (
    <dialog ref={ref} className="reviews-dialog" aria-labelledby={heading} onClose={event => {
      event.currentTarget.querySelectorAll('video').forEach(video => video.pause())
      onClose()
    }}>
      <div className="reviews-dialog-header">
        <h2 id={heading}>{title}</h2>
        <form method="dialog"><button className="button-feedback" type="submit">Закрыть</button></form>
      </div>
      {children}
    </dialog>
  )
}
