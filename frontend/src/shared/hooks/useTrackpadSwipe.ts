import { useEffect, useEffectEvent, type RefObject } from 'react'

/** Advance once per horizontal wheel gesture, including its momentum tail. */
export function useTrackpadSwipe(
  target: RefObject<HTMLElement | null>,
  onStep: (direction: -1 | 1) => void,
  enabled = true,
) {
  const step = useEffectEvent(onStep)

  useEffect(() => {
    const element = target.current
    if (!element || !enabled) return

    let lastEvent = -Infinity
    let distance = 0
    let consumed = false

    function handleWheel(event: WheelEvent) {
      if (event.ctrlKey || event.defaultPrevented || event.target instanceof Element && event.target.closest('dialog')) return
      if (Math.abs(event.deltaX) <= Math.abs(event.deltaY)) return
      if (event.cancelable) event.preventDefault()

      if (event.timeStamp - lastEvent > 160) {
        distance = 0
        consumed = false
      }
      lastEvent = event.timeStamp
      if (consumed) return

      const unit = event.deltaMode === WheelEvent.DOM_DELTA_PAGE ? element!.clientWidth
        : event.deltaMode === WheelEvent.DOM_DELTA_LINE ? 16 : 1
      distance += event.deltaX * unit
      if (Math.abs(distance) < 32) return
      consumed = true
      step(distance > 0 ? 1 : -1)
    }

    element.addEventListener('wheel', handleWheel, { passive: false })
    return () => element.removeEventListener('wheel', handleWheel)
  }, [target, enabled])
}
