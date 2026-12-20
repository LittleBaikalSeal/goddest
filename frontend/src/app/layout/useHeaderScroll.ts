import { useLayoutEffect, useState } from 'react'
import { useDesktop } from '../../shared/hooks/useDesktop'

const threshold = 12

export function useHeaderScroll() {
  const desktop = useDesktop()
  const [position, setPosition] = useState<'top' | 'visible' | 'hidden'>('top')

  useLayoutEffect(() => {
    if (!desktop) return

    let anchor = 0
    let current: typeof position | undefined

    function update() {
      const y = Math.max(0, window.scrollY)
      if (current === 'hidden') anchor = Math.max(anchor, y)
      if (current === 'visible') anchor = Math.min(anchor, y)
      if (y > threshold && Math.abs(y - anchor) < threshold) return

      const next = y <= threshold ? 'top' : y > anchor ? 'hidden' : 'visible'
      anchor = next === 'top' ? 0 : y
      if (current !== next) {
        current = next
        setPosition(next)
      }
    }

    update()
    window.addEventListener('scroll', update, { passive: true })
    return () => window.removeEventListener('scroll', update)
  }, [desktop])

  return desktop ? position : 'top'
}
