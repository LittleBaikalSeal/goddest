import { useCallback, useLayoutEffect, useRef, useState } from 'react'
import { PhotoScale, PhotoViewport } from '../PhotoControls'
import { automatic, usePhotoGestures } from '../usePhotoGestures'
import { createPortal } from 'react-dom'
import {
  SpecialistStage, type Placement, type PortraitPlacements, type PortraitRole, type SpecialistProfile,
} from '../../specialists'
import { useAdminImage } from '../useAdminImage'
import type { Fields, Specialist } from './api'

const noop = () => {}

type Props = {
  data: Fields
  photo: string
  tags: string[]
  id?: string
  people: Specialist[]
  onChange: (placements: PortraitPlacements) => void
}

function profile(data: Fields, photo: string, tags: string[], id?: string): SpecialistProfile {
  return {
    ...data, id: id ?? 'draft', photo, tags, video: data.videoAssetId ? true : undefined,
    homePortrait: data.homePortrait ?? undefined,
  }
}

export function PortraitEditor({ data, photo, tags, id, people, onChange }: Props) {
  const [desktop, setDesktop] = useState(() => window.innerWidth >= 960)
  const viewport = desktop ? 1440 : 390
  const [role, setRole] = useState<PortraitRole>('primary')
  const [doc, setDoc] = useState<Document | null>(null)
  const [ratio, setRatio] = useState(1)
  const [height, setHeight] = useState(viewport)
  const holder = useRef<HTMLDivElement>(null)
  const stage = useRef<HTMLDivElement>(null)
  const catalogue = role === 'catalogue'
  const current = data.portraitPlacements[role] ?? automatic

  // Keep the published order, including the draft at its prospective position.
  const order = people.filter(p => p.status === 'published' || p.id === id)
  const originalIndex = order.findIndex(p => p.id === id)
  const others = order.filter(p => p.id !== id)
  const index = others.filter((p,i) => p.position < data.position ||
    (p.position === data.position && i < originalIndex)).length
  // Keep the neighbouring photo URL alive when switching to the single-card preview.
  const neighbour = !others.length ? undefined : others[(index + (role === 'secondary' ? others.length-1 : 0)) % others.length]
  const adjacent = useAdminImage(neighbour?.portraitId ? '/v1/media/'+neighbour.portraitId+'/portrait' : undefined)
  const other = !catalogue && neighbour && adjacent?.src ? profile(neighbour,adjacent.src,neighbour.tags,neighbour.id) : undefined
  const self = profile(data,photo,tags,id)
  const secondary = role === 'secondary'
  const mobileCard = catalogue && !desktop

  // Mount immediately in the same-origin frame. Reusing the loaded CSS avoids a
  // second stylesheet request and a zero-height preview while waiting for load.
  const mountFrame = useCallback((frame: HTMLIFrameElement | null) => {
    const target = frame?.contentDocument
    if (!target) return
    target.documentElement.lang = 'ru'
    const style = target.createElement('style')
    style.textContent = Array.from(document.styleSheets)
      .filter(sheet => !sheet.disabled && (!sheet.href || new URL(sheet.href).origin === location.origin))
      .flatMap(sheet => Array.from(sheet.cssRules, rule => rule.cssText))
      .join('\n') + '\nbody{overflow:hidden} .specialists-stage{margin-top:0}'
    target.head.replaceChildren(style)
    setDoc(target)
  }, [])

  useLayoutEffect(() => {
    const box = holder.current
    const scene = stage.current
    if (!doc || !box || !scene) return
    const resize = () => {
      const sceneHeight = scene.getBoundingClientRect().height
      if (box.clientWidth && sceneHeight) {
        setRatio(Math.min(1,box.clientWidth / viewport))
        setHeight(Math.ceil(sceneHeight))
      }
    }
    const observer = new ResizeObserver(resize)
    observer.observe(box)
    observer.observe(scene)
    resize()
    return () => observer.disconnect()
  },[doc,viewport,role,other?.id])

  function adjust(value?: Placement) {
    const next = { ...data.portraitPlacements }
    if (value && (value.x || value.y || value.scale !== 100)) next[role] = value
    else delete next[role]
    onChange(next)
  }

  const gestures = usePhotoGestures(current, adjust, element => {
    const scene = stage.current ?? element
    const css = getComputedStyle(scene)
    const unit = (scene.clientWidth - parseFloat(css.paddingLeft) - parseFloat(css.paddingRight)) * ratio / 100 || 1
    const box = element.getBoundingClientRect()
    return p => ({ x: (p.x - box.left - box.width / 2) / unit, y: (p.y - box.top - box.height / 2) / unit })
  })

  return <div className="grid min-w-0 gap-3">
    <label className="work-field">Предпросмотр
      <select value={role} onChange={e=>setRole(e.target.value as PortraitRole)}>
        <option value="primary">Главная · основной</option>
        {!!others.length && <option value="secondary">Главная · следующий</option>}
        <option value="catalogue">Специалисты</option>
      </select>
    </label>
    <PhotoViewport desktop={desktop} setDesktop={setDesktop} />
    {secondary && adjacent?.error && <p role="alert">{adjacent.error}</p>}
    <div ref={holder} role="group" tabIndex={0} aria-label="Положение портрета"
      className="relative w-full touch-none cursor-grab overflow-hidden rounded-xl select-none active:cursor-grabbing"
      style={{height:height*ratio,visibility:secondary && !other ? 'hidden' : undefined}} {...gestures}>
      {/* Transform scaling mirrors the edges of the mobile card's backdrop blur in Chromium. */}
      <iframe ref={mountFrame} title="Предпросмотр портрета" tabIndex={-1}
        className="pointer-events-none absolute top-0 left-1/2 origin-top"
        style={{width:viewport,height,maxWidth:'none',zoom:mobileCard ? ratio : 1,
          transform:mobileCard ? 'translateX(-50%)' : 'translateX(-50%) scale('+ratio+')'}} />
    </div>
    {doc && createPortal(<div inert className={catalogue ? 'interior-page' : 'home-page'}>
      <main>
        <section className={mobileCard ? 'specialist-catalogue' : catalogue ? 'specialist-showcase' : 'specialists'}>
          <SpecialistStage stage={stage} profile={secondary && other ? other : self}
            next={secondary ? self : other} showcase={catalogue} desktopHome={desktop && !catalogue}
            side={mobileCard ? index%2 ? 'right' : 'left' : undefined}
            advance={!mobileCard && (others.length || secondary) ? noop : undefined} />
        </section>
      </main>
    </div>,doc.body)}
    <PhotoScale scale={current.scale} change={scale => adjust({ ...current, scale })}
      changed={!!data.portraitPlacements[role]} reset={() => adjust()} />
  </div>
}
