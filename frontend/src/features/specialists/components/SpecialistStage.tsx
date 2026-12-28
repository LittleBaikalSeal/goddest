import { VideoDialog } from '../../../shared/ui/VideoDialog'
import { bookingLink } from '../../booking'
import { MobileControls } from '../../../shared/ui/MobileCarousel'
import { ArrowLink } from '../../../shared/ui/ArrowLink'
import { useEffect, useRef, useState } from 'react'
import type { CSSProperties, ReactNode, RefObject } from 'react'
import { GlassArrows } from '../../../shared/ui/glass/GlassArrowButton'
import { BlurLayers } from '../../../shared/ui/BlurLayers'
import { InteriorLink } from '../../../shared/ui/InteriorLink'
import { pagePaths } from '../../../../../shared/site-routes.mjs'
import { GlassIconButton } from '../../../shared/ui/glass/GlassIconButton'
import type { SpecialistProfile, PortraitRole, Placement } from '../profiles'
import savedSettings from '../portrait-settings.json'
import { catalogue } from '../catalogue'
import preview from '../assets/preview.webp'
import mobilePreview from '../assets/preview-mobile.webp'
import play from '../../../shared/assets/play-large.svg'
import arrow from '../../../shared/assets/arrow-right.svg'
import { drawPortraitBackdrop } from './drawPortraitBackdrop'
import './Specialists.css'

export type { PortraitRole, Placement } from '../profiles'
export type PortraitSettings = Record<string, Partial<Record<PortraitRole, Placement>>>

function artwork(profile: SpecialistProfile) {
  return profile.id ? Object.values(catalogue).find(card => card.id === profile.id) : catalogue[profile.surname]
}

const referenceHeadHeight = 735 / 1.81

// Express both the responsive crop and the round preview in head heights.
function portraitGeometry(profile: SpecialistProfile, frame?: typeof catalogue[string]['showcase']) {
  if (!frame) return { width: profile.portraitWidth, inset: 0, face: profile.faceCenter }
  const [x, y, width] = frame
  return {
    width: width / referenceHeadHeight,
    inset: (y - 29) / referenceHeadHeight,
    face: (1278 - x) / width * 100,
  }
}

function portraitStyle(profile: SpecialistProfile, role: PortraitRole, settings: PortraitSettings, fallback?: typeof catalogue[string], showcase = false) {
  const adjustment = profile.portraitPlacements?.[showcase ? 'catalogue' : role]
  const placement = settings[profile.surname]?.[role]
  const scale = (placement?.scale ?? 100) / 100
  const card = artwork(profile) ?? fallback
  const design = role === 'catalogue' ? card?.portrait : undefined
  const { width, inset, face } = portraitGeometry(profile, showcase ? card?.showcase : undefined)
  return {
    translate: adjustment && `${adjustment.x}cqw ${adjustment.y}cqw`,
    scale: adjustment && adjustment.scale / 100,
    '--portrait-width': width * scale,
    '--portrait-inset': inset,
    '--catalogue-width': design && `${design.width * scale / 19.2}cqw`,
    '--catalogue-left': design && `${design.x / 19.2}%`,
    '--catalogue-top': design && `${design.y / 10.8}%`,
    '--face-offset': `-${face}%`,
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

function Portraits({ profile, next, settings, entering, finish, showcase, desktopHome, mobile }: {
  mobile: boolean
  desktopHome: boolean
  showcase: boolean
  profile: SpecialistProfile; next?: SpecialistProfile; settings: PortraitSettings
  entering?: boolean; finish?: () => void
}) {
  const motion = finish ? 'portrait-exit' : entering ? 'portrait-enter' : ''
  function portrait(person: SpecialistProfile, role: 'primary' | 'secondary') {
    const style = portraitStyle(person, role, settings, undefined, showcase)
    const frame = !mobile && (desktopHome || showcase) ? desktopPortrait(person, role, settings, showcase) : undefined
    return { style: { ...style, ...frame }, 'data-framed': desktopHome ? !!frame : person.homePortrait?.role === role }
  }
  return <>
    {next && <img className={`specialist-secondary ${motion}`} {...portrait(next, 'secondary')}
      src={next.photo} alt="" loading={motion ? 'eager' : 'lazy'} />}
    <img className={`specialist-primary ${motion}`} {...portrait(profile, 'primary')}
      data-with-video={mobile && profile.isDoctor && profile.video ? true : undefined}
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
  return [...tags].sort((a, b) => rank(a) - rank(b))
}

const plural = new Intl.PluralRules('ru')

function experience(start?: number | null) {
  if (!start) return
  const years = new Date().getFullYear() - start
  if (years <= 0) return
  const form = plural.select(years)
  return years + ' ' + (form === 'one' ? 'год' : form === 'few' ? 'года' : 'лет')
}

export function SpecialistStage({ mobile = false, profile, next, advance, outgoing, stage, side, detail = false, reviews, showcase = false, desktopHome = false, settings = savedSettings }: {
  mobile?: boolean
  profile: SpecialistProfile; next?: SpecialistProfile; advance?: (direction: -1 | 1) => void;
  outgoing?: { profile: SpecialistProfile; next?: SpecialistProfile; finish: () => void }
  showcase?: boolean; desktopHome?: boolean; stage: RefObject<HTMLDivElement | null>; settings?: PortraitSettings
  side?: 'left' | 'right' | 'auto'; detail?: boolean; reviews?: ReactNode
}) {
  const title = profile.surname + ' ' + profile.given
  const mobileCatalogue = mobile && showcase
  const original = artwork(profile)
  const card = side ? original ?? catalogue[side === 'right' ? 'Тегерлина' : 'Якубовская'] : undefined
  const heading = (card || desktopHome) && original?.heading && [title, profile.given+' '+profile.surname].includes(original.heading.join(' '))
    ? original.heading : [profile.surname, profile.given]
  const tags = profile.tags ?? []
  const touchStart = useRef<number | null>(null)
  const [playing, setPlaying] = useState<string>()
  const [failed, setFailed] = useState<string>()
  const [ready, setReady] = useState<string>()
  const source = profile.isDoctor === true && typeof profile.video === 'string' ? profile.video : undefined
  // Probe only our own player. VK must not receive a request before the visitor opens the dialog.
  useEffect(() => {
    if (!source?.startsWith('/')) return
    const probe = document.createElement('video')
    probe.preload = 'metadata'
    probe.onloadedmetadata = () => { if (probe.videoWidth && probe.videoHeight) setReady(source) }
    probe.src = source
    return () => {
      probe.onloadedmetadata = null
      probe.removeAttribute('src')
      probe.load()
    }
  }, [source])
  const clip = source !== failed && (source === ready || source?.startsWith('https://vkvideo.ru/')) ? source : undefined
  const clinicPreview = showcase || card ? mobilePreview : preview
  const usePreview = clip && (profile.videoCover || profile.id === catalogue['Якубовская'].id)
  const crop = portraitGeometry(profile, original?.showcase)
  const posterStyle = usePreview ? undefined : {
    width: crop.width * 57 + '%',
    top: 6 + crop.inset * 57 + '%',
    transform: 'translateX(-' + crop.face + '%)',
  }
  const url = !detail && profile.id ? pagePaths.specialists + '/' + encodeURIComponent(profile.id) : undefined
  const portraitLink = url && <a className="specialist-portrait-link" href={url}
    tabIndex={-1} aria-hidden="true" />
  const name = card ? heading.join(' ') : <>{heading[0]}<br />{heading[1]}</>
  const labels = homeTags(tags).map(role => <span key={role}>{role}</span>)
  const header = <div className="specialist-home-header" aria-live={advance ? 'polite' : undefined}>
    {mobile ? (
      <div className="specialist-marquee">
        <div className="specialist-marquee-track" key={profile.id ?? title}>
          {/* Three repeats per half keep even a single specialty in view. */}
          {[0, 1, 2, 3, 4, 5].map(copy => (
            <div key={copy} aria-hidden={copy !== 0}>{labels}</div>
          ))}
        </div>
      </div>
    ) : <div className="specialist-home-tags">{labels}</div>}
    <h3 style={mobile ? { '--name-length': Math.max(heading[0].length, heading[1].length) } as CSSProperties : undefined}>
      {url ? <a href={url} className="specialist-name button-feedback">{name}</a> : name}
    </h3>
  </div>

  const video = clip ? (
    <div className="specialist-video" data-portrait={!usePreview || undefined}>
      <img className="specialist-video-still" style={posterStyle} src={profile.videoCover ?? (usePreview ? clinicPreview : profile.photo)} alt="" loading="lazy" />
      <GlassIconButton backgroundRef={stage} drawBackdrop={drawPortraitBackdrop}
        onClick={() => setPlaying(clip)}
        ariaLabel={'Открыть видео специалиста ' + title}>
        <img src={play} alt="" />
      </GlassIconButton>
      {playing === clip && <VideoDialog src={clip} title={title}
        onClose={() => setPlaying(undefined)} onError={() => setFailed(clip)} />}
    </div>
  ) : !mobile && <span aria-hidden="true" className="specialist-video-space" />

  const catalogueCard = !!card || showcase
  const practice = (catalogueCard || reviews != null) && experience(profile.practiceStartYear)
  const bottom = <div className="specialist-home-bottom">
    {video}
    {(practice || reviews) && <div className="specialist-home-stats">
      {practice && <div className="specialist-experience" title={profile.approximateStart ? 'Стаж указан приблизительно' : undefined}>
        <span>Опыт работы:</span>
        <span>{practice}</span>
      </div>}
      {catalogueCard && reviews ? <div className="specialist-rating-slot">{reviews}</div> : reviews}
    </div>}
  </div>

  if (!card) {
    return (
      <div ref={stage} className="specialists-stage specialists-stage--home"
        data-catalogue-card={catalogueCard || undefined}
        onPointerDown={mobile ? event => {
          if (event.target instanceof Element && event.target.closest('dialog')) return
          if (event.isPrimary && event.pointerType === 'touch') touchStart.current = event.clientX
        } : undefined}
        onPointerCancel={mobile ? () => { touchStart.current = null } : undefined}
        onPointerUp={mobile ? event => {
          if (touchStart.current === null) return
          const delta = event.clientX - touchStart.current
          touchStart.current = null
          if (Math.abs(delta) > 48) advance?.(delta < 0 ? 1 : -1)
        } : undefined}>
        {outgoing && <Portraits mobile={mobile} showcase={showcase} desktopHome={desktopHome} key={outgoing.profile.photo} {...outgoing} settings={settings} />}
        <Portraits mobile={mobile} showcase={showcase} desktopHome={desktopHome} key={profile.photo} profile={profile} next={next} settings={settings} entering={!!outgoing} />
        <div className="specialist-fade" aria-hidden="true">{showcase && <BlurLayers smooth />}</div>
        {portraitLink}
        {desktopHome && next?.id && !detail && <a className="specialist-next-link"
          href={pagePaths.specialists + '/' + encodeURIComponent(next.id)}
          aria-label={next.surname + ' ' + next.given} />}

        <div className="specialist-home-left">
          {header}
          {bottom}
        </div>

        {mobileCatalogue && advance ? (
          <div className="specialist-controls">
            <GlassArrows plain backgroundRef={stage} drawBackdrop={drawPortraitBackdrop}
              previousLabel="Предыдущий специалист" nextLabel="Следующий специалист" onMove={advance} />
            <InteriorLink href={bookingLink()} dark className="interior-button-fixed">Записаться</InteriorLink>
          </div>
        ) : mobile ? (
          <MobileControls href={bookingLink()} dark label="Записаться" previous="Предыдущий специалист"
            next="Следующий специалист" onMove={advance} />
        ) : <ArrowLink href={bookingLink()} className="specialist-home-book">Записаться</ArrowLink>}

        {!mobile && advance && (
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

  // Keep the text opposite the portrait even when an editor reorders the list.
  const textSide = card.portrait.x + card.portrait.width / 2 < 960 ? 'right' : 'left'
  return (
    <div ref={stage} className="specialists-stage" data-catalogue-card
      data-profile-side={side === 'auto' ? textSide : side}
      style={{ '--ribbon-x': `${card.ribbonX / 19.2}cqw` } as CSSProperties}>
      <div className="specialist-ribbons" aria-hidden="true" />
      <div className="catalogue-mist catalogue-mist-top" aria-hidden="true"><BlurLayers smooth /></div>
      <img className="specialist-primary" style={portraitStyle(profile, 'catalogue', settings, card)} src={profile.photo} alt="" loading="lazy" />
      <div className="catalogue-mist catalogue-mist-bottom" aria-hidden="true"><BlurLayers smooth /></div>
      {portraitLink}
      <div className="specialist-home-left">
        {header}
        {bottom}
      </div>
    </div>
  )
}
