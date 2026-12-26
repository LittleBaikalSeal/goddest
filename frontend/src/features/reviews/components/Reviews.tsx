import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode, type CSSProperties } from 'react'
import { pagePaths } from '../../../../../shared/site-routes.mjs'
import { useDesktop } from '../../../shared/hooks/useDesktop'
import { LinkedRating, SpecialistRating } from './SpecialistReviews'
import { SectionMarquee } from '../../../shared/ui/SectionMarquee'
import { usePublishedReviews } from '../usePublishedReviews'
import { reviewColumns, serviceColumns, ribbonDuration, ribbonItems } from '../reviewRibbon'
import { ReviewCard } from './ReviewCard'
import { ReviewsDialog } from './ReviewsDialog'
import { ReviewPhotoDialog } from './ReviewPhotoDialog'
import './Reviews.css'

// Both home sections use the same published snapshot and polling timer.
export function Reviews({ homeDesktop: desktop = false, children }: {
  homeDesktop?: boolean
  children?: (render: (id: string) => ReactNode) => ReactNode
}) {
  const state = usePublishedReviews(desktop)
  return <>
    {children?.(id => <SpecialistRating items={state.items} id={id} />)}
    <ReviewShowcase desktop={desktop} state={state} />
  </>
}

// The hero and the ribbon use the same published snapshot and polling timer.
export function ServiceReviews({ id, children }: { id: string; children: (rating: ReactNode) => ReactNode }) {
  const desktop = useDesktop()
  const state = usePublishedReviews(desktop)
  const items = useMemo(() => {
    const linked = state.items?.filter(review => review.serviceIds.includes(id)) ?? []
    return [...new Map(linked.map(review => [review.id,review])).values()]
  }, [state.items, id])
  return <>
    {children(items?.length ? <LinkedRating service reviews={items} /> : null)}
    {!!items.length &&
      <ReviewShowcase desktop={desktop} service state={{ ...state, items }} />}
  </>
}

function ReviewShowcase({ desktop, state, service = false }: {
  desktop: boolean
  state: ReturnType<typeof usePublishedReviews>
  service?: boolean
}) {
  const { items: reviews, error, retry } = state
  const { items, duration } = useMemo(() => {
    const items = ribbonItems(reviews ?? [])
    return { items, duration: ribbonDuration(items, reviews ?? [], desktop) }
  }, [reviews, desktop])
  const columns = service ? serviceColumns(reviews ?? []) : reviewColumns.map(column => ({ ...column, cards: items }))
  const stage = useRef<HTMLDivElement>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  const photoDialog = useRef<HTMLDialogElement>(null)
  const [photo, setPhoto] = useState<{ url: string; alt: string }>()
  const [scale, setScale] = useState(1)
  const [visible, setVisible] = useState(false)
  const [reading, setReading] = useState<string>()

  useLayoutEffect(() => {
    const element = stage.current
    if (!element || !desktop) return
    const measure = () => setScale(Math.min(1, element.clientWidth / 1920))
    measure()
    const resize = new ResizeObserver(measure)
    resize.observe(element)
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting))
    observer.observe(element)
    return () => { resize.disconnect(); observer.disconnect() }
  }, [desktop])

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
  }, [reviews, desktop])

  const selected = reading && reviews?.find(review => review.id === reading)
  function openReviews(id: string) {
    setReading(id)
    dialog.current?.showModal()
  }

  function openPhoto(url: string, alt: string) {
    setPhoto({ url, alt })
    photoDialog.current?.showModal()
  }

  return <section id="reviews" className="reviews overflow-hidden" data-service={service || undefined} aria-labelledby="reviews-heading">
    <h2 id="reviews-heading" className="sr-only">Отзывы</h2>
    <SectionMarquee centered title="Отзывы" subtitle="Оценки" />
    {error && <p className="reviews-message" role="alert">Не удалось обновить отзывы. <button className="button-feedback" onClick={retry}>Повторить</button></p>}
    <div ref={stage} className="reviews-stage relative" data-paused={!!reading || !!photo || !visible}
      style={!desktop ? undefined : { height: 1080 * scale, '--review-scale': scale, '--review-duration': `${Math.max(1, duration)}s` } as CSSProperties}>
      {!desktop ? (
        <div className="reviews-mobile">
          {reviews?.slice(0, 3).map(review => (
            <div className="relative" key={review.id}>
              <ReviewCard review={review} ribbon onOpenPhoto={openPhoto} />
              <button type="button" className="button-feedback absolute inset-0 rounded-[36px]" onClick={() => openReviews(review.id)}
                aria-label={`Прочитать отзыв полностью и посмотреть все отзывы — ${review.author}`} />
            </div>
          ))}
        </div>
      ) : <div className="reviews-window absolute inset-0 overflow-hidden" aria-hidden="true">
        <div className={service ? 'reviews-canvas service-ribbon' : 'reviews-canvas'}>
          {columns.map(({ left, direction, delay, cards }, index) => (
            <div key={index} className="reviews-column" data-column={index} style={{ left }}>
              <div className="review-track" style={{ animationDirection: direction, animationDelay: `${delay}s`,
                animationDuration: service ? `${ribbonDuration(cards, cards, true)}s` : undefined }}>
                {[0, 1].map(copy => <div key={copy} className="review-group">
                  {cards.map((review, slot) => <div key={`${review.id}-${slot}`} className="review-slot"
                    data-review={service && !copy ? review.id : undefined}>
                    <ReviewCard review={review} ribbon onOpenPhoto={openPhoto} />
                  </div>)}
                </div>)}
              </div>
            </div>
          ))}
        </div>
      </div>}
      {!reviews?.length && <p className="reviews-empty" role="status">{!reviews ? error ? 'Отзывы временно недоступны.' : 'Загружаем отзывы…' : 'Опубликованных отзывов пока нет.'}</p>}
      {desktop && !!reviews?.length && (service
        ? <button type="button" className="reviews-all button-feedback" onClick={() => openReviews(reviews[0].id)}>Прочитать все отзывы</button>
        : <a href={pagePaths.reviews} className="reviews-all button-feedback">Прочитать все отзывы</a> )}
    </div>
    <ReviewsDialog ref={dialog} title="Отзывы" onClose={() => setReading(undefined)}>
      {reading && <div className="reviews-list">
        {selected && <ReviewCard review={selected} full onOpenPhoto={openPhoto} />}
        {reviews?.filter(review => review.id !== reading).map(review => (
          <ReviewCard key={review.id} review={review} full onOpenPhoto={openPhoto} />
        ))}
      </div>}
    </ReviewsDialog>
    <ReviewPhotoDialog ref={photoDialog} ribbon src={photo?.url} alt={photo?.alt} onClose={() => setPhoto(undefined)} />
  </section>
}
