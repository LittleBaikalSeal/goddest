import type { CSSProperties, RefObject } from 'react'
import bookingArrow from '../../../shared/assets/booking-arrow.svg'
import { SectionActions } from '../../../shared/ui/SectionActions'
import { GlassIconButton } from '../../../shared/ui/glass/GlassIconButton'
import type { SpecialistProfile } from '../profiles'
import savedSettings from '../portrait-settings.json'
import { catalogue } from '../catalogue'
import star from '../assets/rating-star.svg'
import preview from '../assets/preview.webp'
import play from '../assets/play-large.svg'
import arrow from '../assets/next.svg'
import { drawPortraitBackdrop } from './drawPortraitBackdrop'
import './Specialists.css'

export type PortraitRole = 'primary' | 'secondary' | 'catalogue'
export type Placement = { x: number; y: number; scale: number }
export type PortraitSettings = Record<string, Partial<Record<PortraitRole, Placement>>>

function portraitStyle(profile: SpecialistProfile, role: PortraitRole, settings: PortraitSettings) {
  const placement = settings[profile.surname]?.[role]
  const design = role === 'catalogue' ? catalogue[profile.surname]?.portrait : undefined
  return {
    '--portrait-width': profile.portraitWidth * (placement?.scale ?? 100) / 100,
    '--catalogue-width': design && `${design.width * (placement?.scale ?? 100) / 100 / 19.2}cqw`,
    '--catalogue-left': design && `${design.x / 19.2}%`,
    '--catalogue-top': design && `${design.y / 10.8}%`,
    '--face-offset': `-${profile.faceCenter}%`,
    marginLeft: `${placement?.x ?? 0}cqw`,
    marginTop: `${placement?.y ?? 0}cqw`,
  } as CSSProperties
}

function Portraits({ profile, next, settings, entering, finish }: {
  profile: SpecialistProfile; next?: SpecialistProfile; settings: PortraitSettings
  entering?: boolean; finish?: () => void
}) {
  const motion = finish ? 'portrait-exit' : entering ? 'portrait-enter' : ''
  return <>
    {next && <img className={`specialist-secondary ${motion}`} style={portraitStyle(next, 'secondary', settings)}
      src={next.photo} alt="" loading={motion ? 'eager' : 'lazy'} />}
    <img className={`specialist-primary ${motion}`} style={portraitStyle(profile, 'primary', settings)}
      src={profile.photo} alt={finish ? '' : profile.surname + ' ' + profile.given}
      loading={motion ? 'eager' : 'lazy'} onAnimationEnd={finish} />
  </>
}

export function SpecialistStage({ profile, next, advance, outgoing, stage, side, settings = savedSettings }: {
  profile: SpecialistProfile; next?: SpecialistProfile; advance?: (direction: -1 | 1) => void;
  outgoing?: { profile: SpecialistProfile; next?: SpecialistProfile; finish: () => void }
  stage: RefObject<HTMLDivElement | null>; side?: 'left' | 'right'; settings?: PortraitSettings
}) {
  const title = profile.surname + ' ' + profile.given
  const card = side ? catalogue[profile.surname] : undefined
  const heading = card?.heading ?? [profile.surname, profile.given]
  const description = catalogue[profile.surname]?.description ?? profile.description ?? profile.tags?.join(', ')
  const actions = <SectionActions title={title} description={description} />

  if (!card) {
    const tags = profile.tags?.length ? profile.tags : ['Врач-косметолог', 'Дерматолог', 'Терапевт']
    return (
      <div ref={stage} className="specialists-stage specialists-stage--home">
        {outgoing && <Portraits key={outgoing.profile.photo} {...outgoing} settings={settings} />}
        <Portraits key={profile.photo} profile={profile} next={next} settings={settings} entering={!!outgoing} />
        <div className="specialist-fade" aria-hidden="true" />

        <div className="specialist-home-left">
          <div className="specialist-home-header" aria-live={advance ? 'polite' : undefined}>
            <div className="specialist-home-tags">
              {tags.map((role) => <span key={role}>{role}</span>)}
            </div>
            <h3>{heading[0]}<br />{heading[1]}</h3>
          </div>

          <div className="specialist-home-bottom">
            {profile.video ? (
              <div className="specialist-video">
                <img className="specialist-video-still" src={preview} alt="" loading="lazy" />
                <GlassIconButton
                  backgroundRef={stage}
                  drawBackdrop={drawPortraitBackdrop}
                  disabled
                  ariaLabel="Видео специалиста пока недоступно"
                >
                  <img src={play} alt="" />
                </GlassIconButton>
              </div>
            ) : <div />}

            <div className="specialist-home-stats">
              <div className="specialist-home-stat">
                <span className="specialist-home-stat-label">Опыт работы:</span>
                <span>18 лет</span>
              </div>
              <div className="specialist-home-stat">
                <div className="specialist-home-rating" aria-label="Оценка 5 из 5">
                  <span>5</span>
                  <div className="specialist-home-stars" aria-hidden="true">
                    {Array.from({ length: 5 }, (_, i) => <img key={i} src={star} alt="" width="24" height="24" />)}
                  </div>
                </div>
                <span>34 отзывов</span>
              </div>
            </div>
          </div>
        </div>

        {advance && !next ? <div className="specialist-home-book">{actions}</div> : <a href="#booking" className="specialist-home-book">
          <span>Записаться</span>
          <span><img src={bookingArrow} alt="" width="24" height="24" /></span>
        </a>}

        {advance && (
          <>
            <div className="specialist-prev">
              <GlassIconButton
                backgroundRef={stage}
                drawBackdrop={drawPortraitBackdrop}
                onClick={() => advance(-1)}
                ariaLabel="Предыдущий специалист"
              >
                <img src={arrow} alt="" className="rotate-180" />
              </GlassIconButton>
            </div>
            <div className="specialist-next">
              <GlassIconButton
                backgroundRef={stage}
                drawBackdrop={drawPortraitBackdrop}
                onClick={() => advance(1)}
                ariaLabel={next ? 'Показать специалиста ' + next.surname : 'Следующий специалист'}
              >
                <img src={arrow} alt="" />
              </GlassIconButton>
            </div>
          </>
        )}
      </div>
    )
  }

  return (
    <div ref={stage} className="specialists-stage" data-profile-side={side}
      style={{ '--ribbon-x': `${card.ribbonX / 19.2}cqw`, '--caption-gap': profile.surname === 'Якубовская' ? '0.416667cqw' : '0.104167cqw' } as CSSProperties}>
      <div className="specialist-ribbons" aria-hidden="true" />
      <div className="catalogue-mist catalogue-mist-top" aria-hidden="true"><i /><i /><i /></div>
      <img className="specialist-primary" style={portraitStyle(profile, 'catalogue', settings)} src={profile.photo} alt="" loading="lazy" />
      <div className="catalogue-mist catalogue-mist-bottom" aria-hidden="true"><i /><i /><i /></div>
      <div className="specialist-intro">
        <h3>{heading[0]}<br />{heading[1]}</h3>
        {description && <p>{description}</p>}
        <div className="catalogue-summary">
          <div className="catalogue-rating">
            <span aria-label="Оценка 5 из 5">5 <span className="catalogue-stars" aria-hidden="true">{Array.from({ length: 5 }, (_, i) => <img key={i} src={star} alt="" />)}</span></span>
            <span>34 отзыва</span>
          </div>
          <div className="catalogue-experience"><span>Опыт работы:</span><span>18 лет</span></div>
          {actions}
        </div>
      </div>
      <div className="specialist-tags catalogue-tags">{card.tags.map(tag => <span key={tag.label}
        style={{ '--tag-left': `${tag.x / 19.2}%`, '--tag-top': `${tag.y / 10.8}%` } as CSSProperties}>{tag.label}</span>)}</div>
      {profile.video && <div className="specialist-video">
        <img className="specialist-video-still" src={preview} alt="" loading="lazy" />
        <GlassIconButton backgroundRef={stage} drawBackdrop={drawPortraitBackdrop} disabled ariaLabel="Видео специалиста пока недоступно"><img src={play} alt="" /></GlassIconButton>
      </div>}
    </div>
  )
}
