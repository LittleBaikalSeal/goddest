import { ArrowLink } from '../../../shared/ui/ArrowLink'
import { useRef } from 'react'
import type { CSSProperties, RefObject } from 'react'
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
  const scale = (placement?.scale ?? 100) / 100
  const design = role === 'catalogue' ? (artwork(profile) ?? fallback)?.portrait : undefined
  return {
    translate: adjustment && `${adjustment.x}cqw ${adjustment.y}cqw`,
    scale: adjustment && adjustment.scale / 100,
    '--portrait-width': profile.portraitWidth * scale,
    '--catalogue-width': design && `${design.width * scale / 19.2}cqw`,
    '--catalogue-left': design && `${design.x / 19.2}%`,
    '--catalogue-top': design && `${design.y / 10.8}%`,
    '--face-offset': `-${profile.faceCenter}%`,
    marginLeft: `${placement?.x ?? 0}cqw`,
    marginTop: placement && `${placement.y}cqw`,
  } as CSSProperties
}

function desktopPortrait(profile: SpecialistProfile, role: 'primary' | 'secondary', settings: PortraitSettings, showcase: boolean) {
  const design = artwork(profile)
  const saved = showcase ? undefined : profile.homePortrait
  // Older API frames start at the text column, 65px below the photo viewport.
  const frame = (showcase ? design?.showcase : design?.home[role]) ?? (saved?.role === role
    ? [saved.x, saved.y + 65, saved.width, saved.height] as const
    : undefined)
  if (!frame) return undefined
  const [x, y, width, height] = frame
  const scale = (settings[profile.surname]?.[role]?.scale ?? 100) / 100
  return {
    left: `${x / 19.2}cqw`,
    top: `${y / 19.2}cqw`,
    width: `${width * scale / 19.2}cqw`,
    height: height && `${height * scale / 19.2}cqw`,
    transformOrigin: 'top center',
    transform: !showcase && design?.home.mirrored ? 'scaleX(-1)' : 'none',
  }
}

function Portraits({ profile, next, settings, entering, finish, showcase, desktopHome }: {
  desktopHome: boolean
  showcase: boolean
  profile: SpecialistProfile; next?: SpecialistProfile; settings: PortraitSettings
  entering?: boolean; finish?: () => void
}) {
  const motion = finish ? 'portrait-exit' : entering ? 'portrait-enter' : ''
  function portrait(person: SpecialistProfile, role: 'primary' | 'secondary') {
    const style = portraitStyle(person, role, settings, undefined, showcase)
    const frame = desktopHome || showcase ? desktopPortrait(person, role, settings, showcase) : undefined
    return { style: { ...style, ...frame }, 'data-framed': desktopHome ? !!frame : person.homePortrait?.role === role }
  }
  return <>
    {next && <img className={`specialist-secondary ${motion}`} {...portrait(next, 'secondary')}
      src={next.photo} alt="" loading={motion ? 'eager' : 'lazy'} />}
    <img className={`specialist-primary ${motion}`} {...portrait(profile, 'primary')}
      src={profile.photo} alt={finish ? '' : profile.surname + ' ' + profile.given}
      loading={motion ? 'eager' : 'lazy'} onAnimationEnd={finish} />
  </>
}

const tagOrder = ['Врач-косметолог', 'Косметолог', 'Педиатр', 'Дерматолог', 'Терапевт']

function homeTags(tags: string[]) {
  const rank = (tag: string) => {
    const index = tagOrder.indexOf(tag)
    return index < 0 ? tagOrder.length : index
  }
  const sorted = [...tags].sort((a, b) => rank(a) - rank(b))
  if (sorted.length === 2 && sorted[0] === 'Косметолог' && sorted[1] === 'Медицинская сестра') {
    return [sorted.join('- ')]
  }
  return sorted
}

export function SpecialistStage({ profile, next, advance, outgoing, stage, side, showcase = false, desktopHome = false, settings = savedSettings }: {
  profile: SpecialistProfile; next?: SpecialistProfile; advance?: (direction: -1 | 1) => void;
  outgoing?: { profile: SpecialistProfile; next?: SpecialistProfile; finish: () => void }
  showcase?: boolean; desktopHome?: boolean; stage: RefObject<HTMLDivElement | null>; side?: 'left' | 'right'; settings?: PortraitSettings
}) {
  const title = profile.surname + ' ' + profile.given
  const original = artwork(profile)
  const fallback = side === 'right' ? catalogue['Тегерлина'] : catalogue['Якубовская']
  const card = side ? original ?? fallback : undefined
  const heading = (card || desktopHome) && original?.heading && [title, profile.given+' '+profile.surname].includes(original.heading.join(' '))
    ? original.heading : [profile.surname, profile.given]
  const description = profile.description ?? original?.description ?? profile.tags?.join(', ')
  const tags = profile.tags ?? original?.tags.map(tag => tag.label) ?? []
  const player = useRef<HTMLDialogElement>(null)
  const clip = typeof profile.video === 'string' ? profile.video : undefined
  const actions = (
    <SectionActions title={title} description={description}>
      <ArrowLink href="#booking">Записаться</ArrowLink>
    </SectionActions>
  )

  const video = (profile.video || original) && (
    <div className="specialist-video">
      <img className="specialist-video-still" src={profile.video && profile.id ? profile.photo : preview} alt="" loading="lazy" />
      <GlassIconButton backgroundRef={stage} drawBackdrop={drawPortraitBackdrop} disabled={!clip}
        onClick={() => player.current?.showModal()} ariaLabel={clip ? 'Открыть видео специалиста' : 'Видео специалиста пока недоступно'}>
        <img src={play} alt="" />
      </GlassIconButton>
      {clip && <dialog key={clip} ref={player} aria-label={title} className="m-auto max-w-[95vw] rounded-xl bg-black text-white"
        onClose={e => e.currentTarget.querySelector('video')?.pause()}>
        <form method="dialog" className="text-right"><button className="button-feedback button-feedback-light p-3">Закрыть</button></form>
        <video className="max-h-[80dvh] max-w-full" src={clip} controls playsInline preload="none" />
      </dialog>}
    </div>
  )

  if (!card) {
    return (
      <div ref={stage} className="specialists-stage specialists-stage--home">
        {outgoing && <Portraits showcase={showcase} desktopHome={desktopHome} key={outgoing.profile.photo} {...outgoing} settings={settings} />}
        <Portraits showcase={showcase} desktopHome={desktopHome} key={profile.photo} profile={profile} next={next} settings={settings} entering={!!outgoing} />
        <div className="specialist-fade" aria-hidden="true" />

        <div className="specialist-home-left">
          <div className="specialist-home-header" aria-live={advance ? 'polite' : undefined}>
            <div className="specialist-home-tags">
              {(desktopHome && original ? homeTags(tags) : tags).map(role => <span key={role}>{role}</span>)}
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

        {advance && !next
          ? <div className="specialist-home-book">{actions}</div>
          : <ArrowLink href="#booking" className="specialist-home-book">Записаться</ArrowLink>}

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
