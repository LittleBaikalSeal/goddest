import type { ReactNode } from 'react'
import { useCarouselDrag } from '../hooks/useCarouselDrag'
import arrow from '../assets/arrow-right.svg'
import { InteriorLink } from './InteriorLink'
import { Pagination } from './Pagination'
import './MobileCarousel.css'

type Controls = {
  href: string
  label: string
  previous: string
  next: string
  dark?: boolean
}

export function MobileControls({ href, label, previous, next, dark, onMove }: Controls & {
  onMove?: (direction: -1 | 1) => void
}) {
  return (
    <div className="mobile-controls">
      {onMove && <button className="button-feedback" type="button" aria-label={previous} onClick={() => onMove(-1)}>
        <img src={arrow} alt="" className="rotate-180" />
      </button>}
      <InteriorLink href={href} dark={dark} className="interior-button-fixed">{label}</InteriorLink>
      {onMove && <button className="button-feedback" type="button" aria-label={next} onClick={() => onMove(1)}>
        <img src={arrow} alt="" />
      </button>}
    </div>
  )
}

export function MobileCarousel<T>({ items, children, ...controls }: (Controls | { paginationLabel: string }) & {
  items: readonly T[]
  children: (item: T, active: boolean) => ReactNode
}) {
  const count = items.length
  const { deck, gestures, position, step, align } = useCarouselDrag(count, width => -(width + 8) / width)
  const center = count > 1 ? Math.round(position) : 0
  if (!count) return null

  const wrap = (index: number) => ((index % count) + count) % count
  const page = wrap(center) + 1
  function goToPage(target: number, direction?: -1 | 1) {
    if (direction) return step(direction)
    const delta = target - page
    // Use the nearest copy of the requested slide in the looping track.
    align(center + (Math.abs(delta) > count / 2 ? delta - Math.sign(delta) * count : delta))
  }

  return (
    <>
      <div className="mobile-carousel" ref={deck} aria-live={'paginationLabel' in controls ? 'polite' : undefined} {...gestures}>
        {(count > 1 ? [-2, -1, 0, 1, 2] : [0]).map(offset => {
          const index = center + offset
          const distance = count > 1 ? index - position : 0
          return (
            <div key={index} inert={offset !== 0} style={{ translate: `calc((100% + 8px) * ${distance})` }}>
              {children(items[wrap(index)], offset === 0)}
            </div>
          )
        })}
      </div>
      {'paginationLabel' in controls ? (
        <Pagination compact loop label={controls.paginationLabel} page={page} pageCount={count} onChange={goToPage} />
      ) : <MobileControls {...controls} onMove={count > 1 ? step : undefined} />}
    </>
  )
}
