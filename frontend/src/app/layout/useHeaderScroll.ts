import { useLayoutEffect, useState } from 'react'
import { useDesktop } from '../../shared/hooks/useDesktop'

const revealDistance = 12
const hideDistance = 24
type Position = 'top' | 'leaving' | 'visible' | 'hidden'

export function useHeaderScroll() {
  const desktop = useDesktop()
  const [position, setPosition] = useState<Position>('top')

  useLayoutEffect(() => {
    if (!desktop) return

    let anchor = 0
    let current: Position | undefined

    function update() {
      const y = Math.max(0, window.scrollY)
      if (current === 'hidden' || current === 'leaving') anchor = Math.max(anchor, y)
      if (current === 'visible') anchor = Math.min(anchor, y)
      // Ignore small downward corrections while the header is sliding into view.
      const distance = y > anchor ? hideDistance : revealDistance
      if (y > revealDistance && Math.abs(y - anchor) < distance) return

      // Keep the initial header artwork while it slides out for the first time.
      let next: Position
      if (y <= revealDistance) next = 'top'
      else if (current === 'top') next = 'leaving'
      else next = y > anchor ? 'hidden' : 'visible'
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

  return { desktop, position: desktop ? position : 'top' } as const
}
