import { BlurLayers } from '../../../shared/ui/BlurLayers'
import { MobileControls } from '../../../shared/ui/MobileCarousel'
import desktopRibbon from '../assets/ribbon-desktop.webp'
import { useDesktop } from '../../../shared/hooks/useDesktop'
import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { SectionMarquee } from '../../../shared/ui/SectionMarquee'
import { GlassIconButton } from '../../../shared/ui/glass/GlassIconButton'
import { GlassArrows } from '../../../shared/ui/glass/GlassArrowButton'
import { useCarouselDrag } from '../../../shared/hooks/useCarouselDrag'
import { useArticles, type Card } from '../api'
import { RelatedArticles } from './PublicationCards'
import { articlePosition } from '../carousel'
import { drawArticleBackdrop, drawVideoBackdrop } from './drawArticleBackdrop'
import pinnedPreview from '../assets/pinned-preview-desktop.webp'
import desktopPortrait from '../assets/pinned-desktop.webp'
import mobilePortrait from '../assets/pinned-portrait.webp'
import pin from '../assets/pin.svg'
import play from '../../../shared/assets/play-large.svg'
import ribbonLeft from '../assets/ribbon-left.svg'
import './Articles.css'

// Only this media revision has a cropped portrait. A replacement cover must come from the API.
export const croppedPortrait = '/c5428553-c5df-48c7-94f9-8c663bd4769e/image/1.webp'

export function Articles({ variant }: { variant?: 'device' | 'service' }) {
  return variant ? <RelatedArticles variant={variant} /> : <ArticleShowcase />
}

function ArticleShowcase() {
  const desktop = useDesktop()
  const { feed } = useArticles()
  const articles = feed?.items ?? []
  const { position: dragPosition, deck, gestures, step } = useCarouselDrag(articles.length, () => desktop ? -.3 : -1, { mouseDrag: true })
  const stage = useRef<HTMLDivElement>(null)
  const activeLink = useRef<HTMLAnchorElement>(null)
  const followLink = useRef(false)
  const multiple = articles.length > 1
  const position = multiple ? dragPosition : 0
  const active = Math.round(position)
  useLayoutEffect(() => {
    if (!followLink.current) return
    followLink.current = false
    activeLink.current?.focus({ preventScroll: true })
  }, [active])
  if (!articles.length) return null
  const wrap = (index: number) => ((index % articles.length) + articles.length) % articles.length
  return (
    <section id="articles" className="articles overflow-hidden min-[960px]:overflow-x-clip min-[960px]:overflow-y-visible" aria-labelledby="articles-heading">
      <h2 id="articles-heading" className="sr-only">Статьи и новости</h2>
      <SectionMarquee centered title="Статьи" subtitle="Новости" />
      <div className="articles-body">
        {feed?.pinned && <PinnedArticle key={feed.pinned.id} first={feed.pinned} home />}

        {(multiple || !feed?.pinned) && <div ref={stage} className="article-stage" role="region" aria-label="Карусель статей" tabIndex={multiple ? 0 : undefined} onKeyDown={!multiple ? undefined : event => {
          if (event.key === 'Tab') followLink.current = false
          if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
            event.preventDefault()
            followLink.current = event.target instanceof HTMLAnchorElement
            step(event.key === 'ArrowRight' ? 1 : -1)
          }
        }}>
          <div ref={deck} className="article-deck" {...gestures}>
            {Array.from({ length: multiple ? 6 : 1 }, (_, slot) => {
              const index = multiple ? Math.floor(position) - 2 + slot : 0
              const offset = index - position
              const layout = desktop ? articlePosition(offset, true) : null
              const center = index === active
              const item = articles[wrap(index)]
              return (
                <article key={index} data-article-photo data-pinned={item.pinned || undefined}
                  data-active={center} className="article-card" aria-hidden={!center} inert={!desktop && !center}
                  style={layout ? {
                    '--article-x': `${layout.x}em`, '--article-angle': `${layout.angle}deg`,
                    width: `${layout.width}em`, height: `${layout.height}em`,
                    opacity: Math.max(0, Math.min(1, 3 - Math.abs(offset))), zIndex: Math.round(100 - Math.abs(offset) * 20),
                  } as CSSProperties : { translate: `${offset * 100}%` }}>
                  <img className="article-photo" src={item.image} alt="" loading="lazy" draggable={false} />
                  {center && <a ref={activeLink} draggable={false} className="absolute inset-0 z-10" href={`/articles/${item.slug}`}>
                    <div className="article-card-copy" style={{ opacity: Math.max(0, 1 - Math.abs(offset) * 5) }}>
                      <h3 aria-live="polite">{item.title}</h3>
                      <p>{item.description}</p>
                    </div>
                  </a>}
                </article>
              )
            })}
          </div>
          {desktop && multiple && <div className="article-navigation glass-arrows-scaled">
            <GlassArrows
              backgroundRef={stage} drawBackdrop={drawArticleBackdrop}
              previousLabel="Предыдущая статья" nextLabel="Следующая статья"
              onMove={step}
            />
          </div>}
          <span className="sr-only" role="status">Публикация {wrap(active) + 1} из {articles.length}</span>
        </div>}

        {!desktop && <MobileControls href="/articles" label="Все новости" previous="Предыдущая статья"
          next="Следующая статья" onMove={multiple ? step : undefined} />}
      </div>
    </section>
  )
}

function ArticleVideo({ video, still }: { video: Card['video']; still: string }) {
  const preview = useRef<HTMLImageElement>(null)
  const container = useRef<HTMLDivElement>(null)
  const returnFocus = useRef(false)
  const [playing, setPlaying] = useState(false)

  useLayoutEffect(() => {
    if (playing) container.current?.querySelector('video')?.focus({ preventScroll: true })
    else if (returnFocus.current) container.current?.querySelector('button')?.focus({ preventScroll: true })
    returnFocus.current = false
  }, [playing])

  return <div ref={container} className="article-pinned-video">
    {video && playing ? (
      <video className="article-player" src={video} autoPlay controls playsInline aria-label="Видео публикации"
        onEnded={event => {
          returnFocus.current = event.currentTarget === document.activeElement
          setPlaying(false)
        }} />
    ) : <>
      <img ref={preview} className="article-pinned-video-still" src={still} alt="" loading="lazy" />
      <div className="article-play glass-arrows-scaled">
        <GlassIconButton
          backgroundRef={preview}
          drawBackdrop={drawVideoBackdrop}
          ariaLabel={video ? 'Смотреть видео публикации' : 'Видео публикации пока недоступно'}
          disabled={!video}
          onClick={() => setPlaying(true)}
        >
          <img src={play} alt="" />
        </GlassIconButton>
      </div>
    </>}
  </div>
}

export function PinnedArticle({ first, home = false }: { first: Card; home?: boolean }) {
  const desktop = useDesktop()
  const useOriginalPortrait = first.cover.endsWith(croppedPortrait)
  const cover = useOriginalPortrait ? (desktop ? desktopPortrait : mobilePortrait) : first.cover
  const still = first.preview ?? (useOriginalPortrait && !first.video ? pinnedPreview : first.image)

  return (
    <article className="article-pinned">
      <div className="article-pinned-art" aria-hidden="true">
        {desktop && <>
          <img src={ribbonLeft} alt="" className="article-pinned-ribbon article-pinned-ribbon--left" />
          <img src={desktopRibbon} alt="" className="article-pinned-ribbon article-pinned-ribbon--right" />
        </>}
        <img
          className="article-pinned-portrait"
          data-card={cover === first.image}
          data-original={useOriginalPortrait}
          src={cover}
          alt=""
          loading={home ? 'lazy' : 'eager'}
        />
      </div>
      <div className="article-pinned-fade" aria-hidden="true"><BlurLayers smooth={home} /></div>

      <div className="article-pinned-layout">
        <div className="article-pinned-label">
          <img src={pin} alt="" width="24" height="24" />
          <span>Закреплено</span>
        </div>

        <div className="article-pinned-side">
          <div className="article-pinned-copy">
            <h3><a className="article-pinned-link" href={`/articles/${first.slug}`}><span>{first.title}</span></a></h3>
            <p>{first.description}</p>
          </div>

          <ArticleVideo key={first.video} video={first.video} still={still} />
        </div>
      </div>
    </article>
  )
}
