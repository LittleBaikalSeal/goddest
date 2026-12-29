import { useLayoutEffect, useRef, useState } from 'react'
import { procedureTitle, slideArtwork } from '../services'
import { PhotoViewport } from './PhotoControls'
import { usePhotoGestures, type PhotoPosition } from './usePhotoGestures'
import { frames, previewFrame, viewsFor, type Placement, type View, type previewCopy } from './photoPreview'
import './SitePhotoPreview.css'

function ServiceArt({ placement }: { placement: Placement }) {
  if (placement.kind !== 'service' && placement.kind !== 'serviceHero') return null
  const slug = placement.slug ?? ''
  if (placement.paired && placement.kind === 'serviceHero') return <>
    <div className="doctor"><canvas /></div><div className="client"><canvas /></div>
  </>
  const art = placement.kind === 'service' ? slideArtwork(slug, '') : undefined
  if (!art) return <div className="hero-photo"><canvas /></div>
  return art.map(({ frame: [x, y, w, h], mirror, rotation, crop }, i) =>
    <div key={i} style={{ left: x+'em', top: y+'em', width: w+'em', height: h+'em', scale: mirror ? '-1 1' : undefined }}>
      <canvas style={crop && {
        left: crop[0]+'%', top: crop[1]+'%', width: crop[2]+'%', height: crop[3]+'%',
        rotate: rotation ? rotation+'deg' : undefined, transformOrigin: 'top left',
      }} />
    </div>)
}

function ReviewGrid({ index, video, count }: Extract<Placement, { kind: 'review' }>) {
  const total = Math.min(3, count + Number(video))
  return <div className="review-grid">
    {Array.from({ length: total }, (_, i) => <div key={i}>
      {i === index + Number(video) && <canvas />}
      {i === 2 && count + Number(video) > 3 && <span>+{count + Number(video) - 3}</span>}
    </div>)}
  </div>
}

// Map screen movement to the visible image, including object-fit and rotated artwork.
function photoCoordinates(element: HTMLDivElement, start: { x: number; y: number }) {
  const images = Array.from(element.querySelectorAll('canvas'))
  const image = images.find(canvas => {
    const rect = canvas.parentElement!.getBoundingClientRect()
    return start.x >= rect.left && start.x <= rect.right && start.y >= rect.top && start.y <= rect.bottom
  }) ?? images[0]
  const rect = image.getBoundingClientRect()
  const css = getComputedStyle(image)
  const angle = (parseFloat(css.rotate) || 0) * Math.PI / 180
  const mirror = getComputedStyle(image.parentElement!).scale.startsWith('-') ? -1 : 1
  let w = angle ? image.offsetWidth : rect.width
  let h = angle ? image.offsetHeight : rect.height
  if (css.objectFit === 'cover' || css.objectFit === 'contain') {
    const fit = css.objectFit === 'cover' ? Math.max : Math.min
    const scale = fit(w / image.width, h / image.height)
    w = image.width * scale
    h = image.height * scale
  }
  return (point: { x: number; y: number }) => {
    const x = (point.x - rect.left - rect.width / 2) * mirror
    const y = point.y - rect.top - rect.height / 2
    return {
      x: (x * Math.cos(angle) + y * Math.sin(angle)) * 100 / (w || 1),
      y: (y * Math.cos(angle) - x * Math.sin(angle)) * 100 / (h || 1),
    }
  }
}

export function SitePhotoPreview({ placement, ratio, paint, copy, position, change }: {
  position: PhotoPosition; change: (next: PhotoPosition) => void
  copy: ReturnType<typeof previewCopy>
  placement: Placement; ratio: number; paint: (canvas: HTMLCanvasElement) => void
}) {
  const stage = useRef<HTMLDivElement>(null)
  const [desktop, setDesktop] = useState(() => window.innerWidth >= 960)
  const views = viewsFor(placement).filter(v => desktop || (
    v !== 'side' && v !== 'catalogue' && !(v === 'review' && placement.kind === 'review' && placement.index > 0)
  ))
  const [selected, setSelected] = useState<View>()
  const view = selected && views.includes(selected) ? selected : views[0]
  const label = frames[view]?.[0]
  const gestures = usePhotoGestures(position, change, photoCoordinates)
  const { width, height, radius } = previewFrame(view ?? 'catalogue', desktop, placement, ratio)
  const hero = view === 'serviceHero' || view === 'catalogue'
  const promo = view === 'promo' || view === 'side'
  const article = view === 'article' || view === 'home'
  const cover = view === 'cover' || view === 'pinned'
  const product = 'slug' in placement ? placement.slug : undefined

  const heading = hero
    ? copy.catalogueTitle || procedureTitle({ slug: product ?? '', cardTitle: copy.cardTitle ?? '', title: copy.title || label })
    : ((promo || view === 'service') && copy.cardTitle) || (view === 'referral' ? copy.headline : copy.title) || label
  const description = hero ? (copy.cataloguePriceItemId ? '' : copy.summary)
    : view === 'service' ? copy.summary : view === 'referral' ? copy.text : copy.description

  useLayoutEffect(() => {
    stage.current?.querySelectorAll('canvas').forEach(paint)
  }, [paint, view, desktop])

  return <section className="grid min-w-0 gap-3" aria-label="Как на сайте">
    {view && <label className="work-field">Предпросмотр
      <select value={view} onChange={e => setSelected(e.target.value as View)}>
        {views.map(v => <option key={v} value={v}>{frames[v][0]}</option>)}
      </select>
    </label>}
    <PhotoViewport desktop={desktop} setDesktop={setDesktop} />
    {!view ? <p className="admin-muted text-sm">Это изображение используется только на компьютере.</p> :
    <div className="site-photo-frame touch-none cursor-grab select-none active:cursor-grabbing"
      tabIndex={0} role="group" aria-label="Положение фото" {...gestures}
      style={{ width: `min(100%, ${40 * width / height}dvh, ${desktop ? 576 : 390}px)` }}>
      <div ref={stage} className="site-photo" data-phone={!desktop} data-view={view} data-product={product}
        data-fallback={placement.kind === 'article'} aria-hidden="true"
        style={{ aspectRatio: width / height, fontSize: `calc(100cqw / ${width})`, borderRadius: radius+'em' }}>
        {hero ? <ServiceArt placement={placement} /> : desktop && view === 'review' && placement.kind === 'review'
          ? <ReviewGrid {...placement} /> : <canvas />}
        {view === 'promo' && <div className="blur-layer"><canvas /></div>}
        {(view === 'still' || view === 'pageVideo') && <span className="play">▶</span>}
        {(hero || promo || article || cover || view === 'service' || view === 'promoHero' || view === 'referral') &&
          <div className="caption">
            {promo && copy.expires && <time>До {copy.expires.split('-').reverse().join('.')}</time>}
            <strong>{heading}</strong><p>{description}</p>
          </div>}
        {promo && <div className="actions">
          {copy.amount && <strong>{copy.amount} ₽</strong>}
          <span>Подробнее</span><span>Записаться</span>
        </div>}
      </div>
    </div>}
  </section>
}
