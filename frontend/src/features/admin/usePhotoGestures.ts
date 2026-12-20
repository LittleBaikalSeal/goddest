import { useRef, type PointerEvent } from 'react'

type Point = { x: number; y: number }
export type PhotoPosition = Point & { scale: number }
export const automatic: PhotoPosition = { x: 0, y: 0, scale: 100 }
const clamp = (n: number) => Math.round(Math.max(-100, Math.min(100, n)) * 100) / 100

function measure(points: Map<number, Point>) {
  const [a, b = a] = points.values()
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, distance: Math.hypot(a.x - b.x, a.y - b.y) }
}

// Rebase on each change of pointer count so lifting one finger continues a drag.
export function usePhotoGestures(current: PhotoPosition, change: (next: PhotoPosition) => void,
  coordinates: (element: HTMLDivElement, start: Point) => (point: Point) => Point) {
  const points = useRef(new Map<number, Point>())
  const gesture = useRef<{ start: ReturnType<typeof measure>; position: PhotoPosition; map: (point: Point) => Point } | null>(null)

  function rebase(element: HTMLDivElement) {
    if (!points.current.size) {
      gesture.current = null
      return
    }
    const start = measure(points.current)
    gesture.current = { start, position: current, map: coordinates(element, start) }
  }

  function end(e: PointerEvent<HTMLDivElement>) {
    if (points.current.delete(e.pointerId)) rebase(e.currentTarget)
  }

  return {
    onPointerDown(e: PointerEvent<HTMLDivElement>) {
      if (e.button !== 0 || points.current.size >= 2) return
      e.currentTarget.setPointerCapture(e.pointerId)
      points.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
      rebase(e.currentTarget)
    },
    onPointerMove(e: PointerEvent<HTMLDivElement>) {
      const g = gesture.current
      if (!g || !points.current.has(e.pointerId)) return
      points.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
      const now = measure(points.current)
      const { start, position, map } = g
      const scale = start.distance ? Math.round(Math.max(50, Math.min(200, position.scale * now.distance / start.distance))) : position.scale
      const a = map(start)
      const b = map(now)
      change({
        x: clamp(b.x + (position.x - a.x) * scale / position.scale),
        y: clamp(b.y + (position.y - a.y) * scale / position.scale),
        scale,
      })
    },
    onPointerUp: end,
    onPointerCancel: end,
    onLostPointerCapture: end,
    onKeyDown(e: React.KeyboardEvent<HTMLDivElement>) {
      const dx = Number(e.key === 'ArrowRight') - Number(e.key === 'ArrowLeft')
      const dy = Number(e.key === 'ArrowDown') - Number(e.key === 'ArrowUp')
      if (!dx && !dy) return
      e.preventDefault()
      change({ ...current, x: clamp(current.x + dx), y: clamp(current.y + dy) })
    },
  }
}
