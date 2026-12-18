import { useRef } from 'react'
import type { CSSProperties, RefObject } from 'react'
import bookingArrow from '../../../shared/assets/booking-arrow.svg'
import { SectionActions } from '../../../shared/ui/SectionActions'
import { GlassIconButton } from '../../../shared/ui/glass/GlassIconButton'
import type { SpecialistProfile, PortraitRole, Placement } from '../profiles'
import savedSettings from '../portrait-settings.json'
import { catalogue } from '../catalogue'
import star from '../../../shared/assets/rating-star.svg'
import preview from '../assets/preview.webp'
import play from '../../../shared/assets/play-large.svg'
import arrow from '../../../shared/assets/arrow-right.svg'
import { drawPortraitBackdrop } from './drawPortraitBackdrop'
import './Specialists.css'

export type { PortraitRole, Placement } from '../profiles'
export type PortraitSettings = Record<string, Partial<Record<PortraitRole, Placement>>>

function artwork(profile: SpecialistProfile) {
  return profile.id ? Object.values(catalogue).find(card => card.id === profile.id) : catalogue[profile.surname]
}

function portraitStyle(profile: SpecialistProfile, role: PortraitRole, settings: PortraitSettings, fallback?: typeof catalogue[string], showcase = false) {
  const adjustment = profile.portraitPlacements?.[showcase ? 'catalogue' : role]
  const placement = settings[profile.surname]?.[role]
  const frame = profile.homePortrait?.role === role ? profile.homePortrait : undefined
  const scale = (placement?.scale ?? 100) / 100
  const design = role === 'catalogue' ? (artwork(profile) ?? fallback)?.portrait : undefined
  return {
    translate: adjustment && `${adjustment.x}cqw ${adjustment.y}cqw`,
    scale: adjustment && adjustment.scale / 100,
    '--portrait-width': profile.portraitWidth * scale,
    '--home-left': frame && `${frame.x / 19.2}cqw`,
    '--home-top': frame && `${frame.y / 19.2}cqw`,
    '--home-width': frame && `${frame.width * scale / 19.2}cqw`,
    '--home-height': frame && `${frame.height * scale / 19.2}cqw`,
    '--catalogue-width': design && `${design.width * scale / 19.2}cqw`,
    '--catalogue-left': design && `${design.x / 19.2}%`,
    '--catalogue-top': design && `${design.y / 10.8}%`,
    '--face-offset': `-${profile.faceCenter}%`,
    marginLeft: `${placement?.x ?? 0}cqw`,
    marginTop: `${placement?.y ?? 0}cqw`,
  } as CSSProperties
}

function Portraits({ profile, next, settings, entering, finish, showcase }: {
  showcase: boolean
  profile: SpecialistProfile; next?: SpecialistProfile; settings: PortraitSettings
  entering?: boolean; finish?: () => void
}) {
  const motion = finish ? 'portrait-exit' : entering ? 'portrait-enter' : ''
  return <>
    {next && <img className={`specialist-secondary ${motion}`} data-framed={next.homePortrait?.role === 'secondary'} style={portraitStyle(next, 'secondary', settings)}
      src={next.photo} alt="" loading={motion ? 'eager' : 'lazy'} />}
    <img className={`specialist-primary ${motion}`} data-framed={profile.homePortrait?.role === 'primary'} style={portraitStyle(profile, 'primary', settings, undefined, showcase)}
      src={profile.photo} alt={finish ? '' : profile.surname + ' ' + profile.given}
      loading={motion ? 'eager' : 'lazy'} onAnimationEnd={finish} />
  </>
}

export function SpecialistStage({ profile, next, advance, outgoing, stage, side, showcase = false, settings = savedSettings }: {
  profile: SpecialistProfile; next?: SpecialistProfile; advance?: (direction: -1 | 1) => void;
  outgoing?: { profile: SpecialistProfile; next?: SpecialistProfile; finish: () => void }
  showcase?: boolean; stage: RefObject<HTMLDivElement | null>; side?: 'left' | 'right'; settings?: PortraitSettings
}) {
  const title = profile.surname + ' ' + profile.given
  const original = artwork(profile)
  const fallback = side === 'right' ? catalogue['Тегерлина'] : catalogue['Якубовская']
  const card = side ? original ?? fallback : undefined
  const heading = card?.heading && original?.heading && [title, profile.given+' '+profile.surname].includes(original.heading.join(' '))
    ? original.heading : [profile.surname, profile.given]
  const description = profile.description ?? original?.description ?? profile.tags?.join(', ')
  const tags = profile.tags ?? original?.tags.map(tag => tag.label) ?? []
  const player = useRef<HTMLDialogElement>(null)
  const clip = typeof profile.video === 'string' ? profile.video : undefined
  const actions = <SectionActions title={title} description={description} />

  const video = (profile.video || original) && (
    <div className="specialist-video">
      <img className="specialist-video-still" src={profile.video && profile.id ? profile.photo : preview} alt="" loading="lazy" />
      <GlassIconButton backgroundRef={stage} drawBackdrop={drawPortraitBackdrop} disabled={!clip}
        onClick={() => player.current?.showModal()} ariaLabel={clip ? 'Открыть видео специалиста' : 'Видео специалиста пока недоступно'}>
        <img src={play} alt="" />
      </GlassIconButton>
      {clip && <dialog key={clip} ref={player} aria-label={title} className="m-auto max-w-[95vw] rounded-xl bg-black text-white"
        onClose={e => e.currentTarget.querySelector('video')?.pause()}>
        <form method="dialog" className="text-right"><button className="p-3">Закрыть</button></form>
        <video className="max-h-[80dvh] max-w-full" src={clip} controls playsInline preload="none" />
      </dialog>}
    </div>
  )

  if (!card) {
    return (
      <div ref={stage} className="specialists-stage specialists-stage--home">
        {outgoing && <Portraits showcase={showcase} key={outgoing.profile.photo} {...outgoing} settings={settings} />}
        <Portraits showcase={showcase} key={profile.photo} profile={profile} next={next} settings={settings} entering={!!outgoing} />
        <div className="specialist-fade" aria-hidden="true" />

        <div className="specialist-home-left">
          <div className="specialist-home-header" aria-live={advance ? 'polite' : undefined}>
            <div className="specialist-home-tags">
              {tags.map((role) => <span key={role}>{role}</span>)}
            </div>
            <h3>{heading[0]}<br />{heading[1]}</h3>
          </div>

          <div className="specialist-home-bottom">
            {video || <div />}

            {original && <div className="specialist-home-stats">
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
            </div>}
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
      <img className="specialist-primary" style={portraitStyle(profile, 'catalogue', settings, fallback)} src={profile.photo} alt="" loading="lazy" />
      <div className="catalogue-mist catalogue-mist-bottom" aria-hidden="true"><i /><i /><i /></div>
      <div className="specialist-intro">
        <h3>{heading[0]}<br />{heading[1]}</h3>
        {description && <p>{description}</p>}
        <div className="catalogue-summary">
          {original && <><div className="catalogue-rating">
            <span aria-label="Оценка 5 из 5">5 <span className="catalogue-stars" aria-hidden="true">{Array.from({ length: 5 }, (_, i) => <img key={i} src={star} alt="" />)}</span></span>
            <span>34 отзыва</span>
          </div>
          <div className="catalogue-experience"><span>Опыт работы:</span><span>18 лет</span></div></>}
          {actions}
        </div>
      </div>
      <div className="specialist-tags catalogue-tags">{tags.map((label,i) => {
        const tag = card.tags[i] ?? fallback.tags[i % fallback.tags.length]
        return <span key={label} style={{ '--tag-left': `${tag.x / 19.2}%`, '--tag-top': `${tag.y / 10.8}%` } as CSSProperties}>{label}</span>
      })}</div>
      {video}
    </div>
  )
}
