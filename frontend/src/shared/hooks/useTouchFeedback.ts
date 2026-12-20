import { useEffect } from 'react'

// Some touch browsers delay :active until release inside a scrollable strip.
export function useTouchFeedback() {
  useEffect(() => {
    let pressed: Element | null = null
    function clear() {
      pressed?.removeAttribute('data-touch-pressed')
      pressed = null
    }
    function start(event: PointerEvent) {
      clear()
      if (event.pointerType !== 'touch' || !event.isPrimary || !(event.target instanceof Element)) return
      pressed = event.target.closest('button:enabled, a[href]')
      pressed?.setAttribute('data-touch-pressed', '')
    }
    const controller = new AbortController()
    const options = { capture: true, passive: true, signal: controller.signal }
    document.addEventListener('pointerdown', start, options)
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      document.addEventListener(type, clear, options)
    }
    window.addEventListener('blur', clear, { signal: controller.signal })
    return () => {
      controller.abort()
      clear()
    }
  }, [])
}
