import { useRef, useState, type ReactNode } from 'react'
import pin from '../assets/pin.svg'
import type { Review } from '../data'
import '../../../shared/ui/glass/GlassArrowButton.css'
import star from '../../../shared/assets/rating-star.svg'
import outline from '../assets/star-outline.svg'
import yandex from '../assets/yandex.svg'
import gisBase from '../assets/gis-base.svg'
import gisMask from '../assets/gis-mask.svg'
import gisDetail from '../assets/gis-detail.svg'
import gisWordmark from '../assets/gis-wordmark.svg'
import play from '../assets/play.svg'

export function ReviewSource({ source }: { source: Review['source'] }) {
  if (source === 'manual') return null
  return <span className="review-source" aria-label={source === '2gis' ? '2ГИС' : 'Яндекс'}>
    {source === 'yandex' ? <img src={yandex} alt="" className="review-yandex" /> : <span className="review-gis">
      <img className="review-gis-base" src={gisBase} alt="" />
      <img className="review-gis-fill" src={gisBase} alt="" />
      <span className="review-gis-detail" style={{ maskImage: `url(${gisMask})` }}><img src={gisDetail} alt="" /></span>
      <img className="review-gis-wordmark" src={gisWordmark} alt="" />
    </span>}
  </span>
}

export function ReviewStars({ rating, onChange }: { rating: number; onChange?: (rating: number) => void }) {
  return <span className={`review-stars${onChange ? ' review-stars--input' : ''}`} role={onChange ? 'group' : 'img'} aria-label={onChange ? 'Количество звёзд' : `${rating} из 5 звёзд`}>
    {[0, 1, 2, 3, 4].map(index => <span className="review-star" key={index}>
      <img src={outline} alt="" />
      <span className="review-star-fill" style={{ width: `${Math.max(0, Math.min(1, rating - index)) * 100}%` }}><img src={star} alt="" /></span>
      {onChange && <>
        {index > 0 && <button type="button" className="button-feedback review-star-choice review-star-choice--half" aria-label={`${index} с половиной из 5 звёзд`} aria-pressed={rating === index + .5} onClick={() => onChange(index + .5)} />}
        <button type="button" className="button-feedback review-star-choice" data-first={index === 0} aria-label={`${index + 1} из 5 звёзд`} aria-pressed={rating === index + 1} onClick={() => onChange(index + 1)} />
      </>}
    </span>)}
  </span>
}

function ReviewPlay() {
  return <span className="review-play glass-arrow"><img src={play} alt="" /></span>
}

export function ReviewVideoPlayer({ src, onError }: { src: string; onError: () => void }) {
  const player = useRef<HTMLVideoElement>(null)
  const [started, setStarted] = useState(false)

  function playVideo() {
    const video = player.current
    if (!video) return
    video.currentTime = 0
    video.play().catch(() => {
      if (video.isConnected) onError()
    })
  }

  return <div className="review-player">
    <video ref={player} src={`${src}#t=0.001`} playsInline preload="metadata" controls={started}
      onPlaying={() => setStarted(true)} onError={onError} />
    {!started && <button type="button" aria-label="Воспроизвести видеоотзыв" onClick={playVideo}>
      <ReviewPlay />
    </button>}
  </div>
}

type ReviewCardProps = {
  review: Review
  pinned?: boolean
  full?: boolean
  ribbon?: boolean
  specialistName?: string
  onOpenPhoto?: (url: string, alt: string) => void
  renderMedia?: (asset: Review['photos'][number]) => ReactNode
}

function reviewDate(value: string) {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value.split('-').reverse().join('.')
  if (!/^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}/.test(value)) return value
  const timestamp = new Date(value)
  return Number.isNaN(timestamp.getTime()) ? value : timestamp.toLocaleDateString('ru-RU')
}

export function ReviewCard({ review, pinned = false, full = false, ribbon = false, specialistName, onOpenPhoto, renderMedia }: ReviewCardProps) {
  const video = !full && (review.variant === 'video' || !review.photos.length) ? review.video : undefined
  const photoLimit = (review.previewLimit ?? 1) - (video ? 1 : 0)
  const photos = full ? review.photos : review.photos.slice(0, photoLimit)
  const remaining = review.photos.length - photos.length
  const previewVideo = video && <span className="review-video" aria-label="Видеоотзыв">
    {ribbon ? <canvas key={video.url} data-preview={video.url} /> :
      <video src={`${video.url}#t=0.1`} muted playsInline preload="metadata" tabIndex={-1} />}
    <ReviewPlay />
  </span>
  return <article className={`review-card review-card--${review.variant}${full ? ' review-card--full' : ''}`}>
    <header className="review-author">
      <span className="review-avatar">{review.avatar ? <img src={review.avatar} alt="" loading="lazy" referrerPolicy="no-referrer" onError={event => { event.currentTarget.hidden = true }} /> : review.author.slice(0, 1)}</span>
      <div className="review-author-copy">
        <div className="review-author-line"><span>{pinned && <img className="review-pin" src={pin} alt="Закреплённый отзыв" />}{review.author}</span><time>{reviewDate(review.date)}</time></div>
        <p>{review.isDemo ? <strong>Тестовый отзыв</strong> : specialistName ? `Специалист: ${specialistName}` : review.branch}</p>
      </div>
    </header>
    <div className="review-content">
      <div className="review-rating">
        <ReviewStars rating={review.rating} />
        <ReviewSource source={review.source} />
      </div>
      <div className="review-body">
        {review.text.trim() && <p className="review-text">{review.text}</p>}
        {photos.length > 0 ? <div className="review-photos">
          {previewVideo}
          {photos.map((photo, index) => renderMedia ? renderMedia(photo) : <button className="media-feedback" key={photo.id} type="button" disabled={!onOpenPhoto}
            tabIndex={full ? undefined : -1} aria-label={`Открыть фото отзыва ${index + 1}`}
            onClick={() => onOpenPhoto?.(photo.url, `Фото отзыва ${index + 1}`)}>
            <img src={photo.url} alt={`Фото отзыва ${index + 1}`} width={photo.width} height={photo.height} loading="lazy" />
            {photos.length > 1 && remaining > 0 && index === photos.length - 1 &&
              <span className="review-photo-count">+{remaining}</span>}
          </button>)}
        </div> : previewVideo}
        {full && review.video && (renderMedia ? renderMedia(review.video) : <video data-review-video src={review.video.url} controls playsInline preload="none" onPlay={event => {
          document.querySelectorAll<HTMLVideoElement>('video[data-review-video]').forEach(video => { if (video !== event.currentTarget) video.pause() })
        }} />)}
      </div>
    </div>
  </article>
}
