import { HelpHeading } from '../help/HelpHeading'
import { useRef, useState, type PointerEvent } from 'react'
import {
  constrainTransform, defaultTransform, frameAspectRatio, maxZoom, minimumScale, offsetRanges,
  type ImageTransform,
} from '../../../../../shared/work-frame.mjs'
import { FramedPhoto, type FramedImage } from '../../works'
import { sideTitle, type Side } from './api'

type Point = { x: number; y: number }
type Mode = 'split' | 'overlay' | 'originals'
const modes: { id: Mode; label: string }[] = [
  { id: 'split', label: 'Разделение' },
  { id: 'overlay', label: 'Наложение' },
  { id: 'originals', label: 'Оригиналы' },
]

export function PhotoEditor({ photos, onChange }: {
  photos: Record<Side, FramedImage>
  onChange: (side: Side, change: (previous: ImageTransform) => ImageTransform) => void
}) {
  const [side, setSide] = useState<Side>('before')
  const [mode, setMode] = useState<Mode>('split')
  const [split, setSplit] = useState(50)
  const [opacity, setOpacity] = useState(50)
  const points = useRef(new Map<number, Point>())
  const frame = useRef<HTMLDivElement>(null)
  const selected = photos[side]

  function update(patch: Partial<ImageTransform>) {
    onChange(side, (previous) => constrainTransform(selected, { ...previous, ...patch }))
  }

  function pointerDown(event: PointerEvent<HTMLDivElement>) {
    if (event.button !== 0 || points.current.size >= 2) return
    event.currentTarget.setPointerCapture(event.pointerId)
    points.current.set(event.pointerId, { x: event.clientX, y: event.clientY })
  }

  function pointerMove(event: PointerEvent<HTMLDivElement>) {
    const prior = points.current.get(event.pointerId)
    if (!prior || !frame.current) return
    const next = { x: event.clientX, y: event.clientY }
    const other = [...points.current.entries()].find(([id]) => id !== event.pointerId)?.[1]
    points.current.set(event.pointerId, next)
    const rect = frame.current.getBoundingClientRect()
    const oldCenter = other ? midpoint(prior, other) : prior
    const newCenter = other ? midpoint(next, other) : next
    const ratio = other ? distance(next, other) / Math.max(1, distance(prior, other)) : 1
    const oldX = (oldCenter.x - rect.left - rect.width / 2) / rect.width
    const oldY = (oldCenter.y - rect.top - rect.height / 2) / rect.width
    const dx = (newCenter.x - oldCenter.x) / rect.width
    const dy = (newCenter.y - oldCenter.y) / rect.width

    onChange(side, (previous) => {
      const scale = Math.min(maxZoom, Math.max(minimumScale(selected, previous.rotation), previous.scale * ratio))
      const zoom = scale / previous.scale
      return constrainTransform(selected, {
        ...previous,
        offsetX: oldX + (previous.offsetX - oldX) * zoom + dx,
        offsetY: oldY + (previous.offsetY - oldY) * zoom + dy,
        scale,
      })
    })
  }

  function moveDivider(event: PointerEvent<HTMLDivElement>) {
    if (!frame.current) return
    const { left, width } = frame.current.getBoundingClientRect()
    setSplit(Math.round(Math.min(100, Math.max(0, (event.clientX - left) * 100 / width))))
  }

  const imageTransform = selected.transform
  const { horizontal, vertical } = offsetRanges(selected, imageTransform)
  const lockedX = horizontal.min === horizontal.max
  const lockedY = vertical.min === vertical.max

  function selectMode(next: Mode) {
    points.current.clear()
    setMode(next)
  }

  function selectSide(next: Side) {
    points.current.clear()
    setSide(next)
  }

  return (
    <section className="space-y-4" aria-labelledby="crop-title">
      <HelpHeading topic={'media'}><h2 id="crop-title" className="text-lg font-medium">Кадрирование</h2></HelpHeading>
      <div className="flex flex-wrap gap-2" aria-label="Режим просмотра" role="group">
        {modes.map(({ id, label }) => (
          <button key={id} type="button" className="work-button" aria-pressed={mode === id}
            onClick={() => selectMode(id)} onPointerUp={(event) => selectOnTouch(event, () => selectMode(id))}>
            {label}
          </button>
        ))}
      </div>
      {mode === 'originals' ? (
        <div className="grid grid-cols-2 gap-3">
          {(['before', 'after'] as const).map((id) => (
            <figure className="overflow-hidden rounded-xl border border-[var(--admin-border)]" key={id}>
              <img src={photos[id].src} alt={`Фото «${sideTitle[id]}» целиком`} className="aspect-square w-full object-contain" />
              <figcaption className="p-2 text-sm">{sideTitle[id]}</figcaption>
            </figure>
          ))}
        </div>
      ) : (
        <>
          <div className="flex flex-wrap gap-2" aria-label="Фотография для кадрирования" role="group">
            {(['before', 'after'] as const).map((id) => (
              <button key={id} type="button" className="work-button" aria-pressed={side === id}
                onClick={() => selectSide(id)} onPointerUp={(event) => selectOnTouch(event, () => selectSide(id))}>
                Редактировать «{sideTitle[id]}»
              </button>
            ))}
          </div>
          <div
            ref={frame}
            role="group"
            aria-label="Область кадрирования"
            className="relative isolate touch-none overflow-hidden rounded-xl bg-[#8c9a8c] text-white"
            style={{ aspectRatio: frameAspectRatio }}
            onPointerDown={pointerDown}
            onPointerMove={pointerMove}
            onLostPointerCapture={(event) => points.current.delete(event.pointerId)}
            onPointerCancel={(event) => points.current.delete(event.pointerId)}
          >
            <FramedPhoto photo={photos.before} alt="До процедуры" />
            <div className="pointer-events-none absolute inset-0" style={mode === 'split'
              ? { clipPath: `inset(0 ${100 - split}% 0 0)` }
              : { opacity: opacity / 100 }}>
              <FramedPhoto photo={photos.after} alt="После процедуры" />
            </div>
            {mode === 'split' && (
              <div
                aria-hidden="true"
                className="absolute inset-y-0 z-10 flex w-9 -translate-x-1/2 cursor-ew-resize touch-none items-center justify-center"
                style={{ left: `${split}%` }}
                onPointerDown={(event) => {
                  event.stopPropagation()
                  event.currentTarget.setPointerCapture(event.pointerId)
                  moveDivider(event)
                }}
                onPointerMove={(event) => {
                  event.stopPropagation()
                  if (event.currentTarget.hasPointerCapture(event.pointerId)) moveDivider(event)
                }}
              >
                <div className="absolute inset-y-0 w-0.5 bg-white" />
                <span className="relative rounded-full bg-[#1f1f1f] px-2 py-1">↔</span>
              </div>
            )}
            <span className="pointer-events-none absolute bottom-2 left-2 rounded-full bg-black/70 px-3 py-1 text-xs">После</span>
            <span className="pointer-events-none absolute right-2 bottom-2 rounded-full bg-black/70 px-3 py-1 text-xs">До</span>
          </div>
          <Range label={mode === 'split' ? 'Положение разделителя' : 'Прозрачность «После»'}
            value={mode === 'split' ? split : opacity} min={0} max={100}
            onChange={mode === 'split' ? setSplit : setOpacity} display={`${mode === 'split' ? split : opacity}%`} />
          <div className="grid grid-cols-2 items-end gap-x-4 gap-y-3">
            <Range label="Смещение по горизонтали" value={imageTransform.offsetX} {...horizontal}
              keyStep={0.005} onChange={(offsetX) => update({ offsetX })} display={percent(imageTransform.offsetX)} />
            <Range label="Смещение по вертикали" value={imageTransform.offsetY} {...vertical}
              keyStep={0.005} onChange={(offsetY) => update({ offsetY })} display={percent(imageTransform.offsetY)} />
            <Range label="Масштаб" value={imageTransform.scale} min={minimumScale(selected, imageTransform.rotation)} max={maxZoom}
              keyStep={0.01} onChange={(scale) => update({ scale })} display={percent(imageTransform.scale)} />
            <Range label="Поворот" value={imageTransform.rotation} min={-180} max={180}
              keyStep={1} onChange={(rotation) => update({ rotation })} display={Math.round(imageTransform.rotation * 100) / 100 + '°'} />
          </div>
          {(lockedX || lockedY) && <p role="status" className="admin-muted text-sm">
            Чтобы сдвинуть фото {lockedX && lockedY ? 'по любой оси' : lockedX ? 'по горизонтали' : 'по вертикали'},
            {imageTransform.scale < maxZoom ? ' увеличьте масштаб.' : ' перетащите его ближе к центру кадра.'}
          </p>}
          <button type="button" className="work-button" onClick={() => onChange(side, () => defaultTransform)}>
            Сбросить «{sideTitle[side]}»
          </button>
        </>
      )}
    </section>
  )
}

function midpoint(a: Point, b: Point) {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
}

function selectOnTouch(event: PointerEvent<HTMLButtonElement>, select: () => void) {
  // Mobile browsers can suppress the click immediately after a multi-touch gesture.
  if (event.pointerType === 'touch' && event.isPrimary &&
    event.currentTarget.contains(document.elementFromPoint(event.clientX, event.clientY))) select()
}

function distance(a: Point, b: Point) {
  return Math.hypot(a.x - b.x, a.y - b.y)
}

function percent(value: number) {
  return Math.round(value * 10000) / 100 + '%'
}

function Range({ label, value, min, max, keyStep, display, onChange }: {
  label: string; value: number; min: number; max: number; keyStep?: number
  display: string; onChange: (value: number) => void
}) {
  // Chromium serializes range values with 15 significant digits. Match the DOM
  // bounds to that precision, but use the exact crop limits at both endpoints.
  const lower = Number(min.toPrecision(15))
  const upper = Number(max.toPrecision(15))
  return (
    <label className="grid gap-1 text-sm">
      <span className={`flex flex-wrap justify-between gap-x-2 ${keyStep ? 'max-md:flex-col' : ''}`}>
        {label} <span aria-hidden="true" className="admin-muted tabular-nums">{display}</span>
      </span>
      <input className="min-h-8 w-full accent-[var(--admin-action)]" type="range" min={lower} max={upper} step={keyStep ? 'any' : 1} value={value}
        disabled={min === max}
        onKeyDown={event => {
          if (!keyStep) return
          const direction = Number(event.key === 'ArrowRight' || event.key === 'ArrowUp') -
            Number(event.key === 'ArrowLeft' || event.key === 'ArrowDown')
          if (!direction) return
          event.preventDefault()
          const next = Math.max(min, Math.min(max, value + direction * keyStep))
          if ((next - value) * direction > 1e-12) onChange(next)
        }}
        aria-valuetext={display} onChange={(event) => {
          const next = event.currentTarget.valueAsNumber
          onChange(next === lower ? min : next === upper ? max : next)
        }} />
    </label>
  )
}
