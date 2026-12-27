import { useEffectEvent, useLayoutEffect, useState } from 'react'
import { useDesktop } from '../../shared/hooks/useDesktop'

const revealDistance = 12
const hideDistance = 24
type Position = 'top' | 'leaving' | 'visible' | 'hidden'

export function useHeaderScroll(mobileOpen: boolean) {
  const desktop = useDesktop()
  const [position, setPosition] = useState<Position>('top')

  const readScroll = useEffectEvent(() => {
    const root = document.documentElement
    const bottom = desktop ? Infinity : Math.max(0, root.scrollHeight - root.clientHeight)
    return { y: Math.min(Math.max(0, window.scrollY), bottom), bottom, mobileOpen, desktop }
  })

  useLayoutEffect(() => {
    let anchor = 0
    let current: Position | undefined
    let width = window.innerWidth
    let wasDesktop = readScroll().desktop

    function resize() {
      if (width === window.innerWidth) return
      const scroll = readScroll()
      // Rotation can move the page to keep the same content in view.
      if (current !== 'top' && (!wasDesktop || !scroll.desktop)) anchor = scroll.y
      width = window.innerWidth
      wasDesktop = scroll.desktop
    }

    function update() {
      const scroll = readScroll()
      if (scroll.mobileOpen) return
      const { y, bottom } = scroll
      // A shorter scroll range after a viewport resize is not an upward gesture.
      anchor = Math.min(anchor, bottom)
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
    window.addEventListener('resize', resize)
    return () => {
      window.removeEventListener('scroll', update)
      window.removeEventListener('resize', resize)
    }
  }, [])

  return position
}
