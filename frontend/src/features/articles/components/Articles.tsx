import { useRef, useState, type CSSProperties } from 'react'
import { SectionMarquee } from '../../../shared/ui/SectionMarquee'
import { GlassIconButton } from '../../../shared/ui/glass/GlassIconButton'
import { GlassArrowButton } from '../../../shared/ui/glass/GlassArrowButton'
import { useCarouselDrag } from '../../../shared/hooks/useCarouselDrag'
import { articles } from '../data'
import { articlePosition } from '../carousel'
import { drawArticleBackdrop } from './drawArticleBackdrop'
import pin from '../assets/pin.svg'
import play from '../assets/play.svg'
import bookingArrow from '../assets/booking-arrow.svg'
import './Articles.css'

export function Articles() {
  const { position, deck, gestures, align } = useCarouselDrag(articles.length, () => -.3)
  const stage = useRef<HTMLDivElement>(null)
  const pinned = useRef<HTMLElement>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  const active = Math.round(position)
  const wrap = (index: number) => ((index % articles.length) + articles.length) % articles.length
  const selected = articles[wrap(active)]
  const first = articles[0]
  const [playing, setPlaying] = useState(false)

  return <section id="articles" className="articles overflow-hidden" aria-labelledby="articles-heading">
    <h2 id="articles-heading" className="sr-only">Статьи и новости</h2>
    <SectionMarquee title="Статьи" subtitle="Новости" />
    <div className="articles-body">
      <article ref={pinned} className="article-pinned" data-article-photo data-active="true">
        <img hidden={playing} className="article-photo" src={first.image} alt="Специалисты клиники на профессиональном обучении" loading="lazy" />
        {first.video && <video className="article-player" src={playing ? first.video : undefined} controls={playing} hidden={!playing} playsInline preload="none" />}
        <div className="article-pinned-label"><img src={pin} alt="" /><span>Закреплено</span></div>
        <div className="article-play" hidden={playing}><GlassIconButton backgroundRef={pinned} drawBackdrop={drawArticleBackdrop} ariaLabel={first.video ? "Смотреть видео публикации" : "Видео публикации пока недоступно"} disabled={!first.video} onClick={() => setPlaying(true)}><img src={play} alt="" /></GlassIconButton></div>
        <div className="article-pinned-copy"><h3>{first.title}</h3><p>{first.description}</p></div>
      </article>
      <div ref={stage} className="article-stage" role="region" aria-label="Карусель статей" tabIndex={0} onKeyDown={event => {
        if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
          event.preventDefault()
          align(active + (event.key === 'ArrowRight' ? 1 : -1))
        }
      }}>
        <div ref={deck} className="article-deck" {...gestures}>
          {Array.from({ length: 6 }, (_, slot) => {
            const index = Math.floor(position) - 2 + slot
            const offset = index - position
            const layout = articlePosition(offset)
            const center = index === active
            const item = articles[wrap(index)]
            return <article key={index} data-article-photo data-active={center} className="article-card" inert={!center} style={{
              '--article-x': `${layout.x}em`, '--article-angle': `${layout.angle}deg`,
              width: `${layout.width}em`, height: `${layout.height}em`,
              opacity: Math.max(0, Math.min(1, 3 - Math.abs(offset))), zIndex: Math.round(100 - Math.abs(offset) * 20),
            } as CSSProperties}>
              <img className="article-photo" src={item.image} alt="" loading="lazy" draggable={false} />
              {center && <div className="article-card-copy"><h3 aria-live="polite">{item.title}</h3><p>{item.description}</p></div>}
            </article>
          })}
        </div>
        <div className="article-navigation">
          <GlassArrowButton backgroundRef={stage} drawBackdrop={drawArticleBackdrop} direction="left" ariaLabel="Предыдущая статья" onClick={() => align(active - 1)} />
          <GlassArrowButton backgroundRef={stage} drawBackdrop={drawArticleBackdrop} direction="right" ariaLabel="Следующая статья" onClick={() => align(active + 1)} />
        </div>
        <span className="sr-only" role="status">Публикация {wrap(active) + 1} из {articles.length}</span>
      </div>
      <div className="article-actions">
        <button type="button" onClick={() => dialog.current?.showModal()}>Условия</button>
        <a href="#booking">Записаться <span><img src={bookingArrow} alt="" /></span></a>
      </div>
    </div>
    <dialog ref={dialog} className="article-dialog" aria-labelledby="article-dialog-title">
      <h3 id="article-dialog-title">{selected.title}</h3><p>{selected.description}</p>
      <form method="dialog"><button type="submit">Закрыть</button></form>
    </dialog>
  </section>
}
