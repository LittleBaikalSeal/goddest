import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { pagePaths } from '../../../../../shared/site-routes.mjs'
import { SectionMarquee } from '../../../shared/ui/SectionMarquee'
import { usePublishedReviews } from '../usePublishedReviews'
import { reviewColumns, ribbonDuration, ribbonItems } from '../reviewRibbon'
import { ReviewCard } from './ReviewCard'
import { ReviewsDialog } from './ReviewsDialog'
import { ReviewPhotoDialog } from './ReviewPhotoDialog'
import './Reviews.css'

export function Reviews({ homeDesktop = false }: { homeDesktop?: boolean }) {
  const { items: reviews, error, retry } = usePublishedReviews(homeDesktop)
  const { items, duration } = useMemo(() => {
    const items = ribbonItems(reviews ?? [])
    return { items, duration: ribbonDuration(items, reviews ?? [], homeDesktop) }
  }, [reviews, homeDesktop])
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

  useEffect(() => {
    const element = stage.current
    if (!element || !reviews?.length) return
    const groups = new Map<string, HTMLCanvasElement[]>()
    element.querySelectorAll<HTMLCanvasElement>('canvas[data-preview]').forEach(frame => {
      const url = frame.dataset.preview
      if (url) groups.set(url, [...(groups.get(url) ?? []), frame])
    })
    if (!groups.size) return
    const releases = new Set<() => void>()

    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return
      observer.disconnect()
      for (const [url, copies] of groups) {
        const video = document.createElement('video')
        const release = () => {
          releases.delete(release)
          video.onloadeddata = video.onerror = null
          video.removeAttribute('src')
          video.load()
        }
        releases.add(release)
        video.muted = true
        video.playsInline = true
        video.preload = 'metadata'
        video.onloadeddata = () => {
          // Decode once per source. Repeated slots display the same still, including cross-origin media.
          for (const frame of copies) {
            const density = Math.min(devicePixelRatio, 2)
            frame.width = Math.round(frame.clientWidth * density)
            frame.height = Math.round(frame.clientHeight * density)
            const scale = Math.max(frame.width / video.videoWidth, frame.height / video.videoHeight)
            const width = video.videoWidth * scale
            const height = video.videoHeight * scale
            frame.getContext('2d')?.drawImage(video, (frame.width - width) / 2, (frame.height - height) / 2, width, height)
          }
          release()
        }
        video.onerror = release
        video.src = url + '#t=0.1'
      }
    }, { rootMargin: '400px' })
    observer.observe(element)
    return () => {
      observer.disconnect()
      releases.forEach(release => release())
    }
  }, [reviews])

  function openPhoto(url: string, alt: string) {
    setPhoto({ url, alt })
    photoDialog.current?.showModal()
  }

  return <section id="reviews" className="reviews overflow-hidden" aria-labelledby="reviews-heading">
    <h2 id="reviews-heading" className="sr-only">Отзывы</h2>
    <SectionMarquee centered title="Отзывы" subtitle="Оценки" />
    {error && <p className="reviews-message" role="alert">Не удалось обновить отзывы. <button className="button-feedback" onClick={retry}>Повторить</button></p>}
    <div ref={stage} className="reviews-stage relative" data-paused={(!homeDesktop && paused) || reading || !!photo || !visible}
      style={{ height: 1080 * scale, '--review-scale': scale, '--review-duration': `${Math.max(1, duration)}s` } as CSSProperties}>
      <div className="reviews-window absolute inset-0 overflow-hidden" aria-hidden="true">
        <div className="reviews-canvas">
          {reviewColumns.map((column, index) => <div key={index} className="reviews-column" data-column={index} style={{ left: column.left }}>
            <div className="review-track" style={{ animationDirection: column.direction, animationDelay: `${column.delay}s` }}>
              {[0, 1].map(copy => <div key={copy} className="review-group">
                {items.map((review, slot) => <div key={`${review.id}-${slot}`} className="review-slot">
                  <ReviewCard review={review} ribbon onOpenPhoto={openPhoto} />
                </div>)}
              </div>)}
            </div>
          </div>)}
        </div>
      </div>
      {!reviews?.length && <p className="reviews-empty" role="status">{!reviews ? error ? 'Отзывы временно недоступны.' : 'Загружаем отзывы…' : 'Опубликованных отзывов пока нет.'}</p>}
      {!!reviews?.length && <>
        {!homeDesktop && <button type="button" className="reviews-pause button-feedback" onClick={() => setPaused(value => !value)} aria-pressed={paused}>
          {paused ? 'Продолжить ленту' : 'Приостановить ленту'}
        </button>}
        {homeDesktop ? <a href={pagePaths.reviews} className="reviews-all button-feedback">Прочитать все отзывы</a> :
          <button type="button" className="reviews-all button-feedback" onClick={() => { setReading(true); dialog.current?.showModal() }}>Прочитать все отзывы</button>}
      </>}
    </div>
    <ReviewsDialog ref={dialog} title="Отзывы" onClose={() => setReading(false)}>
      {reading && <div className="reviews-list">{reviews?.map(review => <ReviewCard key={review.id} review={review} full onOpenPhoto={openPhoto} />)}</div>}
    </ReviewsDialog>
    <ReviewPhotoDialog ref={photoDialog} ribbon src={photo?.url} alt={photo?.alt} onClose={() => setPhoto(undefined)} />
  </section>
}
