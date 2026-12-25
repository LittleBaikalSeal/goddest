import { useEffectEvent, useLayoutEffect, useRef, useState, type HTMLAttributes } from 'react'

type CarouselOptions = {
  mouseDrag?: boolean
  min?: number
  max?: number
  duration?: number
  wheelIdleMs?: number
  wheelSmoothingMs?: number
  easing?: (progress: number) => number
  // Optional imperative motion. React only needs positions where the rendered items change.
  motion?: {
    draw: (deck: HTMLDivElement, position: number) => void
    renderKey: (position: number) => number
  }
}

function inDialog(target: EventTarget | null) {
  return target instanceof Element && !!target.closest('dialog')
}

/** Signed width of one step, as a fraction of the gesture surface. */
export function useCarouselDrag(count: number, stepWidth: (width: number) => number, options?: CarouselOptions) {
  const deck = useRef<HTMLDivElement>(null)
  const cursor = useRef(0)
  const frame = useRef(0)
  const destination = useRef<number | null>(null)
  const wheelTarget = useRef<number | null>(null)
  const idle = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const touch = useRef<{ id: number; x: number; y: number; dragging: boolean } | null>(null)
  const suppressClick = useRef(false)
  const [position, setPosition] = useState(0)
  const motion = options?.motion
  useLayoutEffect(() => {
    // Position new items before paint, including after a jump across several slides.
    if (motion && deck.current) motion.draw(deck.current, count > 1 ? cursor.current : 0)
  }, [motion, count, position])

  function update(value: number) {
    const next = options ? Math.max(options.min ?? -Infinity, Math.min(options.max ?? Infinity, value)) : value
    const previous = cursor.current
    cursor.current = next
    if (motion && deck.current) {
      motion.draw(deck.current, next)
      if (motion.renderKey(previous) === motion.renderKey(next)) return
    }
    setPosition(next)
  }

  function stop() {
    destination.current = null
    wheelTarget.current = null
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
    destination.current = target
    function animate(now: number) {
      const t = Math.max(0, Math.min(1, (now - start) / (options?.duration ?? 280)))
      const eased = options?.easing?.(t) ?? (1 - (1 - t) ** 3)
      update(t === 1 ? target : from + (target - from) * eased)
      if (t < 1) frame.current = requestAnimationFrame(animate)
      else destination.current = null
    }
    frame.current = requestAnimationFrame(animate)
  }

  // A second press can arrive before the first slide has crossed the midpoint.
  function step(direction: -1 | 1) {
    align((destination.current ?? Math.round(cursor.current)) + direction)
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
    if (!width || event.ctrlKey || event.defaultPrevented || inDialog(event.target) || Math.abs(event.deltaX) <= Math.abs(event.deltaY)) return
    if (event.cancelable) event.preventDefault()
    const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? width : 1
    const pixels = -event.deltaX * unit
    const smoothing = options?.wheelSmoothingMs
    if (smoothing && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      // Accumulate the gesture independently of the display refresh rate.
      if (wheelTarget.current === null) {
        stop()
        wheelTarget.current = cursor.current
        let last = performance.now()
        const follow = (now: number) => {
          const target = wheelTarget.current
          if (target === null) return
          const fraction = 1 - Math.exp(-Math.max(0, now - last) / smoothing)
          last = now
          update(cursor.current + (target - cursor.current) * fraction)
          frame.current = requestAnimationFrame(follow)
        }
        frame.current = requestAnimationFrame(follow)
      }
      wheelTarget.current += pixels / (width * stepWidth(width))
    } else {
      drag(pixels, width)
    }
    clearTimeout(idle.current)
    idle.current = setTimeout(() => align(Math.round(wheelTarget.current ?? cursor.current)), options?.wheelIdleMs ?? 140)
  })

  useLayoutEffect(() => {
    // A single item starts at zero. A count of zero can mean a temporarily disabled track.
    if (count === 1) cursor.current = 0
    setPosition(cursor.current)
    const element = deck.current
    if (!element || count < 2) return
    const wheel = (event: WheelEvent) => onWheel(event)
    element.addEventListener('wheel', wheel, { passive: false })
    return () => {
      element.removeEventListener('wheel', wheel)
      touch.current = null
      // Complete a requested step or snap a drag before the new count is painted.
      cursor.current = destination.current ?? Math.round(cursor.current)
      stop()
    }
  }, [count])

  const gestures: HTMLAttributes<HTMLDivElement> = {
    onPointerDown: event => {
      suppressClick.current = false
      if (inDialog(event.target)) return
      if (count > 1 && event.isPrimary && (event.pointerType === 'touch' || (options?.mouseDrag && event.button === 0))) {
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
        event.preventDefault()
        event.stopPropagation()
        suppressClick.current = false
      }
    }
  }
  return { deck, position, align, step, gestures }
}
