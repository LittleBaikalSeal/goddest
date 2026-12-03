import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { SectionMarquee } from '../../../shared/ui/SectionMarquee'
import { usePublishedReviews } from '../usePublishedReviews'
import { reviewColumns, ribbonItems } from '../reviewRibbon'
import { ReviewCard } from './ReviewCard'
import './Reviews.css'

export function Reviews() {
  const { items: reviews, error, retry } = usePublishedReviews()
  const items = ribbonItems(reviews ?? [])
  const reviewGroupHeight = items.reduce((height, review) => height + (review.variant === 'video' ? 377 : 256) + 16, 0)
  const stage = useRef<HTMLDivElement>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  const photoDialog = useRef<HTMLDialogElement>(null)
  const [photo, setPhoto] = useState<{ url: string; alt: string }>()
  const [scale, setScale] = useState(1)
  const [visible, setVisible] = useState(false)
  const [paused, setPaused] = useState(false)
  const [reading, setReading] = useState(false)

  useLayoutEffect(() => {
    const element = stage.current
    if (!element) return
    const measure = () => setScale(Math.min(1, element.clientWidth / 1920))
    measure()
    const resize = new ResizeObserver(measure)
    resize.observe(element)
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting))
    observer.observe(element)
    return () => { resize.disconnect(); observer.disconnect() }
  }, [])

  function openPhoto(url: string, alt: string) {
    setPhoto({ url, alt })
    photoDialog.current?.showModal()
  }

  return <section id="reviews" className="reviews overflow-hidden" aria-labelledby="reviews-heading">
    <h2 id="reviews-heading" className="sr-only">Отзывы</h2>
    <SectionMarquee title="Отзывы" subtitle="Оценки" />
    {error && <p className="reviews-message" role="alert">Не удалось обновить отзывы. <button onClick={retry}>Повторить</button></p>}
    <div ref={stage} className="reviews-stage relative" data-paused={paused || reading || !!photo || !visible}
      style={{ height: 1080 * scale, '--review-scale': scale, '--review-duration': `${Math.max(1, reviewGroupHeight / 32)}s` } as CSSProperties}>
      <div className="reviews-window absolute inset-0 overflow-hidden" aria-hidden="true">
        <div className="reviews-canvas">
          {reviewColumns.map((column, index) => <div key={index} className="reviews-column" data-column={index} style={{ left: column.left }}>
            <div className="review-track" style={{ animationDirection: column.direction, animationDelay: `${column.delay}s` }}>
              {[0, 1].map(copy => <div key={copy} className="review-group">
                {items.map((review, slot) => <div key={`${review.id}-${slot}`} className="review-slot">
                  <ReviewCard review={review} onOpenPhoto={openPhoto} />
                </div>)}
              </div>)}
            </div>
          </div>)}
        </div>
      </div>
      {!reviews?.length && <p className="reviews-empty" role="status">{!reviews ? error ? 'Отзывы временно недоступны.' : 'Загружаем отзывы…' : 'Опубликованных отзывов пока нет.'}</p>}
      {!!reviews?.length && <><button type="button" className="reviews-pause" onClick={() => setPaused(value => !value)} aria-pressed={paused}>
        {paused ? 'Продолжить ленту' : 'Приостановить ленту'}
      </button>
      <button type="button" className="reviews-all" onClick={() => { setReading(true); dialog.current?.showModal() }}>Прочитать все отзывы</button></>}
    </div>
    <dialog ref={dialog} className="reviews-dialog" aria-labelledby="reviews-dialog-heading" onClose={() => { setReading(false); dialog.current?.querySelectorAll('video').forEach(video => video.pause()) }}>
      <div className="reviews-dialog-header"><h2 id="reviews-dialog-heading">Отзывы</h2><form method="dialog"><button type="submit">Закрыть</button></form></div>
      <div className="reviews-list">{reviews?.map(review => <ReviewCard key={review.id} review={review} full onOpenPhoto={openPhoto} />)}</div>
    </dialog>
    <dialog ref={photoDialog} className="review-photo-dialog" aria-label="Фото отзыва" onClose={() => setPhoto(undefined)} onClick={event => { if (event.target === event.currentTarget) event.currentTarget.close() }}>
      <div className="reviews-dialog-header"><span>Фото отзыва</span><form method="dialog"><button type="submit" autoFocus>Закрыть фото</button></form></div>
      {photo && <img src={photo.url} alt={photo.alt} />}
    </dialog>
  </section>
}
