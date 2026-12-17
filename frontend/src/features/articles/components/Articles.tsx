import desktopRibbon from '../assets/ribbon-desktop.webp'
import desktopPortrait from '../assets/pinned-desktop.webp'
import { useDesktop } from '../../../shared/hooks/useDesktop'
import { useRef, useState, type CSSProperties } from 'react'
import { SectionMarquee } from '../../../shared/ui/SectionMarquee'
import { GlassIconButton } from '../../../shared/ui/glass/GlassIconButton'
import { GlassArrows } from '../../../shared/ui/glass/GlassArrowButton'
import { useCarouselDrag } from '../../../shared/hooks/useCarouselDrag'
import { articles } from '../data'
import { articlePosition } from '../carousel'
import { drawArticleBackdrop, drawVideoBackdrop } from './drawArticleBackdrop'
import pin from '../assets/pin.svg'
import pinnedPortrait from '../assets/pinned-portrait.png'
import pinnedVideoPreview from '../assets/pinned-video-preview.webp'
import play from '../../../shared/assets/play-large.svg'
import ribbonLeft from '../assets/ribbon-left.svg'
import ribbonRight from '../assets/ribbon-right.svg'
import bookingArrow from '../../../shared/assets/booking-arrow.svg'
import './Articles.css'

export function Articles() {
  const desktop = useDesktop()
  const { position: dragPosition, deck, gestures, align } = useCarouselDrag(articles.length, () => -.3)
  const stage = useRef<HTMLDivElement>(null)
  if (!articles.length) return null
  const multiple = articles.length > 1
  const position = multiple ? dragPosition : 0
  const active = Math.round(position)
  const wrap = (index: number) => ((index % articles.length) + articles.length) % articles.length
  return (
    <section id="articles" className="articles overflow-hidden" aria-labelledby="articles-heading">
      <h2 id="articles-heading" className="sr-only">Статьи и новости</h2>
      <SectionMarquee centered title="Статьи" subtitle="Новости" />
      <div className="articles-body">
        {multiple && <PinnedArticle home />}

        <div ref={stage} className="article-stage" role="region" aria-label="Карусель статей" tabIndex={multiple ? 0 : undefined} onKeyDown={!multiple ? undefined : event => {
          if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
            event.preventDefault()
            align(active + (event.key === 'ArrowRight' ? 1 : -1))
          }
        }}>
          <div ref={deck} className="article-deck" {...gestures}>
            {Array.from({ length: multiple ? 6 : 1 }, (_, slot) => {
              const index = multiple ? Math.floor(position) - 2 + slot : 0
              const offset = index - position
              const layout = articlePosition(offset, desktop)
              const center = index === active
              const item = articles[wrap(index)]
              return (
                <article key={index} data-article-photo data-active={center} className="article-card" inert={!center} style={{
                  '--article-x': `${layout.x}em`, '--article-angle': `${layout.angle}deg`,
                  width: `${layout.width}em`, height: `${layout.height}em`,
                  opacity: Math.max(0, Math.min(1, 3 - Math.abs(offset))), zIndex: Math.round(100 - Math.abs(offset) * 20),
                } as CSSProperties}>
                  <img className="article-photo" src={item.image} alt="" loading="lazy" draggable={false} />
                  {center && <a draggable={false} className="absolute inset-0 z-10" href={`/articles/${item.id}`}>
                    <div className="article-card-copy" style={{ opacity: Math.max(0, 1 - Math.abs(offset) * 5) }}>
                      <h3 aria-live="polite">{item.title}</h3>
                      <p>{item.description}</p>
                    </div>
                  </a>}
                </article>
              )
            })}
          </div>
          {multiple && <div className="article-navigation">
            <GlassArrows
              backgroundRef={stage} drawBackdrop={drawArticleBackdrop}
              previousLabel="Предыдущая статья" nextLabel="Следующая статья"
              onMove={step => align(active + step)}
            />
          </div>}
          <span className="sr-only" role="status">Публикация {wrap(active) + 1} из {articles.length}</span>
        </div>

        {!desktop && <div className="article-actions">
          <a className="article-all" href="/articles">Все статьи</a>
          <a href="#booking">Записаться <span><img src={bookingArrow} alt="" /></span></a>
        </div>}
      </div>
    </section>
  )
}

export function PinnedArticle({ home = false }: { home?: boolean }) {
  const desktop = useDesktop()
  const pinned = useRef<HTMLElement>(null)
  const preview = useRef<HTMLImageElement>(null)
  const usePreview = home && desktop
  const [playing, setPlaying] = useState(false)
  const first = articles.find(item => item.pinned)
  if (!first) return null

  return (
    <article ref={pinned} className="article-pinned">
      <div className="article-pinned-art" aria-hidden="true">
        <img src={ribbonLeft} alt="" className="article-pinned-ribbon article-pinned-ribbon--left" />
        <img src={desktop ? desktopRibbon : ribbonRight} alt="" className="article-pinned-ribbon article-pinned-ribbon--right" />
        <img className="article-pinned-portrait" src={desktop ? desktopPortrait : pinnedPortrait} alt="" loading="lazy" />
      </div>
      <div className="article-pinned-fade" aria-hidden="true" />

      <div className="article-pinned-layout">
        <div className="article-pinned-label">
          <img src={pin} alt="" width="24" height="24" />
          <span>Закреплено</span>
        </div>

        <div className="article-pinned-side">
          <div className="article-pinned-copy">
            <h3><a href={`/articles/${first.id}`}>{first.title}</a></h3>
            <p>{first.description}</p>
          </div>

          <div className="article-pinned-video">
            {first.video && (
              <video
                className="article-player"
                src={playing ? first.video : undefined}
                controls={playing}
                hidden={!playing}
                playsInline
                preload="none"
              />
            )}
            <img ref={preview} className="article-pinned-video-still" hidden={playing} src={pinnedVideoPreview} alt="" loading="lazy" />
            <div className="article-play" hidden={playing}>
              <GlassIconButton
                backgroundRef={usePreview ? preview : pinned}
                drawBackdrop={usePreview ? drawVideoBackdrop : drawArticleBackdrop}
                ariaLabel={first.video ? 'Смотреть видео публикации' : 'Видео публикации пока недоступно'}
                disabled={!first.video}
                onClick={() => setPlaying(true)}
              >
                <img src={play} alt="" />
              </GlassIconButton>
            </div>
          </div>
        </div>
      </div>
    </article>
  )
}
