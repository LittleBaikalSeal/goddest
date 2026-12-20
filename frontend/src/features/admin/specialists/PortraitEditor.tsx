import { useCallback, useLayoutEffect, useRef, useState, type PointerEvent } from 'react'
import { createPortal } from 'react-dom'
import {
  SpecialistStage, type Placement, type PortraitPlacements, type PortraitRole, type SpecialistProfile,
} from '../../specialists'
import { useAdminImage } from '../useAdminImage'
import type { Fields, Specialist } from './api'

const automatic = { x: 0, y: 0, scale: 100 }
const clamp = (n: number) => Math.round(Math.max(-100, Math.min(100, n)) * 100) / 100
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
  const drag = useRef<{ pointer: number; left: number; top: number; start: Placement; unit: number } | null>(null)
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

  function start(e: PointerEvent<HTMLDivElement>) {
    if (!e.isPrimary || e.button !== 0 || !stage.current || !ratio) return
    const scene = stage.current
    const css = getComputedStyle(scene)
    // cqw is based on the content box, excluding mobile padding.
    const unit = (scene.clientWidth - parseFloat(css.paddingLeft) - parseFloat(css.paddingRight)) * ratio / 100
    if (!unit) return
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current = { pointer:e.pointerId, left:e.clientX, top:e.clientY, start:current, unit }
  }
  function move(e: PointerEvent<HTMLDivElement>) {
    const d = drag.current
    if (!d || d.pointer !== e.pointerId) return
    adjust({ ...d.start, x:clamp(d.start.x + (e.clientX-d.left)/d.unit), y:clamp(d.start.y + (e.clientY-d.top)/d.unit) })
  }

  return <div className="grid min-w-0 gap-3">
    <label className="work-field">Предпросмотр
      <select value={role} onChange={e=>setRole(e.target.value as PortraitRole)}>
        <option value="primary">Главная · основной</option>
        {!!others.length && <option value="secondary">Главная · следующий</option>}
        <option value="catalogue">Специалисты</option>
      </select>
    </label>
    <div role="group" aria-label="Вид предпросмотра" className="grid grid-cols-2 gap-2">
      <button type="button" className="work-button" aria-pressed={desktop} onClick={()=>setDesktop(true)}>Компьютер</button>
      <button type="button" className="work-button" aria-pressed={!desktop} onClick={()=>setDesktop(false)}>Телефон</button>
    </div>
    <p className="admin-muted text-sm">Перетащите портрет в кадре. Положение и масштаб общие для обоих экранов.</p>
    {secondary && adjacent?.error && <p role="alert">{adjacent.error}</p>}
    <div ref={holder} role="group" tabIndex={0} aria-label="Положение портрета"
      className="relative w-full touch-none cursor-grab overflow-hidden rounded-xl select-none active:cursor-grabbing"
      style={{height:height*ratio,visibility:secondary && !other ? 'hidden' : undefined}} onPointerDown={start} onPointerMove={move}
      onLostPointerCapture={()=>{ drag.current = null }}
      onKeyDown={e=>{
        const dx = Number(e.key==='ArrowRight') - Number(e.key==='ArrowLeft')
        const dy = Number(e.key==='ArrowDown') - Number(e.key==='ArrowUp')
        if (!dx && !dy) return
        e.preventDefault()
        adjust({...current,x:clamp(current.x+dx),y:clamp(current.y+dy)})
      }}>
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
    <label className="grid gap-1 text-sm">Масштаб
      <input className="h-11 w-full accent-[var(--admin-focus)]" type="range" min="50" max="200" value={current.scale}
        onChange={e=>adjust({...current,scale:Number(e.target.value)})} />
    </label>
    <button className="work-button" type="button" disabled={!data.portraitPlacements[role]} onClick={()=>adjust()}>
      Сбросить к автоматическому
    </button>
  </div>
}
