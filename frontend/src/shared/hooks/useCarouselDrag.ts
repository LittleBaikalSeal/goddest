import { useEffect, useEffectEvent, useRef, useState, type HTMLAttributes } from 'react'

/** Signed width of one step, as a fraction of the gesture surface. */
export function useCarouselDrag(count: number, stepWidth: (width: number) => number, options?: { min: number; max: number }) {
  const deck = useRef<HTMLDivElement>(null)
  const cursor = useRef(0)
  const frame = useRef(0)
  const idle = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const touch = useRef<{ id: number; x: number; y: number; dragging: boolean } | null>(null)
  const suppressClick = useRef(false)
  const [position, setPosition] = useState(0)
  function update(value: number) {
    const next = options ? Math.max(options.min, Math.min(options.max, value)) : value
    cursor.current = next
    setPosition(next)
  }

  function stop() {
    clearTimeout(idle.current)
    cancelAnimationFrame(frame.current)
  }

  function align(target: number) {
    stop()
    const from = cursor.current
    if (from === target || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      update(target)
      return
    }
    const start = performance.now()
    function animate(now: number) {
      const t = Math.min(1, (now - start) / 280)
      update(t === 1 ? target : from + (target - from) * (1 - (1 - t) ** 3))
      if (t < 1) frame.current = requestAnimationFrame(animate)
    }
    frame.current = requestAnimationFrame(animate)
  }

  function drag(pixels: number, width: number) {
    stop()
    update(cursor.current + pixels / (width * stepWidth(width)))
  }

  function finishTouch(event: { pointerId: number }) {
    if (touch.current?.id !== event.pointerId) return
    if (touch.current.dragging) align(Math.round(cursor.current))
    touch.current = null
  }

  const onWheel = useEffectEvent((event: WheelEvent) => {
    const width = deck.current?.clientWidth
    if (!width || event.ctrlKey || event.defaultPrevented || Math.abs(event.deltaX) <= Math.abs(event.deltaY)) return
    if (event.cancelable) event.preventDefault()
    const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? width : 1
    drag(-event.deltaX * unit, width)
    idle.current = setTimeout(() => align(Math.round(cursor.current)), 140)
  })

  useEffect(() => {
    const element = deck.current
    if (!element || count < 2) return
    const wheel = (event: WheelEvent) => onWheel(event)
    element.addEventListener('wheel', wheel, { passive: false })
    return () => {
      element.removeEventListener('wheel', wheel)
      touch.current = null
      stop()
    }
  }, [count])

  const gestures: HTMLAttributes<HTMLDivElement> = {
    onPointerDown: event => {
      suppressClick.current = false
      if (count > 1 && event.pointerType === 'touch' && event.isPrimary) {
        touch.current = { id: event.pointerId, x: event.clientX, y: event.clientY, dragging: false }
      }
    },
    onPointerMove: event => {
      const gesture = touch.current
      if (count < 2 || !gesture || gesture.id !== event.pointerId) return
      const dx = event.clientX - gesture.x
      if (!gesture.dragging) {
        if (Math.abs(dx) < 5 || Math.abs(dx) <= Math.abs(event.clientY - gesture.y)) return
        gesture.dragging = true
        suppressClick.current = true
        event.currentTarget.setPointerCapture(event.pointerId)
      }
      drag(dx, event.currentTarget.clientWidth)
      gesture.x = event.clientX
    },
    onPointerUp: finishTouch,
    onPointerCancel: finishTouch,
    onClickCapture: event => {
      if (suppressClick.current && event.detail) {
        event.stopPropagation()
        suppressClick.current = false
      }
    }
  }
  return { deck, position, align, gestures }
}
