import { useLayoutEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { GlassArrowButton } from '../../../shared/ui/glass/GlassArrowButton'
import type { Work } from '../types'
import { BeforeAfterSlider } from './BeforeAfterSlider'
import { drawWorksBackdrop } from './drawWorksBackdrop'

export function WorksCarousel({ items, loading }: { items: readonly Work[]; loading: boolean }) {
  const count = items.length
  // Two copies at each end keep a neighbor visible while the track wraps.
  const start = count > 1 ? 2 : 0
  const end = start + count
  const firstId = items[0]?.id
  const [activeIndex, setActiveIndex] = useState(start)
  const carousel = useRef<HTMLUListElement>(null)
  const requestedIndex = useRef<number | null>(null)
  const stride = useRef(0)
  const [comparisons, setComparisons] = useState<Record<string, number>>({})
  const active = start ? Math.min(activeIndex, end + start - 1) : 0

  function workIndex(index: number) {
    return (index - start + count) % count
  }

  useLayoutEffect(() => {
    requestedIndex.current = null
    const list = carousel.current
    if (!list || !start) return

    function measure() {
      if (!list) return
      stride.current = list.children[1].getBoundingClientRect().left - list.children[0].getBoundingClientRect().left
    }
    measure()
    list.scrollTo({ left: start * stride.current, behavior: 'instant' })
    const observer = new ResizeObserver(measure)
    observer.observe(list)
    observer.observe(list.children[0])

    let timer: ReturnType<typeof setTimeout>
    function settle() {
      if (!list || !stride.current) return
      const index = Math.round(list.scrollLeft / stride.current)
      if (Math.abs(index * stride.current - list.scrollLeft) > 1) return
      requestedIndex.current = null
      if (index >= start && index < end) return
      const original = start + (index - start + count) % count
      // Update the card styling and scroll offset before the same paint.
      flushSync(() => setActiveIndex(original))
      list.scrollTo({ left: original * stride.current, behavior: 'instant' })
    }
    function scheduleSettle() {
      clearTimeout(timer)
      timer = setTimeout(settle, 150)
    }
    const nativeScrollEnd = 'onscrollend' in list
    list.addEventListener(nativeScrollEnd ? 'scrollend' : 'scroll', nativeScrollEnd ? settle : scheduleSettle)
    return () => {
      observer.disconnect()
      clearTimeout(timer)
      list.removeEventListener(nativeScrollEnd ? 'scrollend' : 'scroll', nativeScrollEnd ? settle : scheduleSettle)
    }
  }, [count, end, firstId, start])

  function move(direction: -1 | 1) {
    const list = carousel.current
    if (!list || !start) return

    const index = requestedIndex.current ?? Math.round(list.scrollLeft / stride.current)
    const target = Math.max(0, Math.min(list.children.length - 1, index + direction))
    requestedIndex.current = target
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    list.scrollTo({ left: target * stride.current, behavior: reducedMotion ? 'instant' : 'smooth' })
  }

  return (
    <div className="works-carousel-frame relative">
      <ul
        ref={carousel}
        id="works-carousel"
        aria-label="Фотографии до и после процедур"
        className="works-carousel flex snap-x snap-mandatory overflow-x-auto overflow-y-hidden"
        tabIndex={start ? 0 : undefined}
        onScroll={(event) => {
          if (stride.current) setActiveIndex(Math.round(event.currentTarget.scrollLeft / stride.current))
        }}
        onPointerDown={() => { requestedIndex.current = null }}
        onWheel={() => { requestedIndex.current = null }}
        onKeyDown={(event) => {
          if (event.target !== event.currentTarget || !start) return
          if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
            event.preventDefault()
            move(event.key === 'ArrowLeft' ? -1 : 1)
          }
        }}
      >
        {Array.from({ length: end + start }, (_, index) => {
          const item = items[workIndex(index)]
          const copy = index < start || index >= end
          const position = index < active ? 'left' : index > active ? 'right' : 'center'

          return (
            <li
              key={copy ? `copy-${index < start ? 'before' : 'after'}-${item.id}` : item.id}
              className="works-card min-w-0 shrink-0 snap-center"
              data-position={position}
              inert={copy || position !== 'center'}
              aria-current={!copy && position === 'center' ? 'true' : undefined}
            >
              <BeforeAfterSlider
                before={item.before}
                after={item.after}
                title={item.service || item.title}
                preview={copy}
                lazy={Math.abs(index - active) > 1 && Math.abs(Math.abs(index - active) - count) > 1}
                comparison={comparisons[item.id] ?? 50}
                onComparisonChange={(value) => setComparisons(previous => ({ ...previous, [item.id]: value }))}
                liveGlass={false}
              />
            </li>
          )
        })}
      </ul>
      {count === 0 && (
        <p role="status" className="absolute inset-0 flex items-center justify-center px-8 text-center text-[#1f1f1f]/60">
          {loading ? 'Загружаем работы…' : 'Работы в этой категории скоро появятся.'}
        </p>
      )}
      {start > 0 && (
        <>
          <p aria-live="polite" className="sr-only">Работа {workIndex(active) + 1} из {count}</p>
          <div className="works-carousel-controls pointer-events-none absolute inset-x-8 top-1/2 flex -translate-y-1/2 justify-between">
            <GlassArrowButton
              backgroundRef={carousel}
              drawBackdrop={drawWorksBackdrop}
              direction="left"
              onClick={() => move(-1)}
              ariaLabel="Прокрутить работы назад"
            />
            <GlassArrowButton
              backgroundRef={carousel}
              drawBackdrop={drawWorksBackdrop}
              direction="right"
              onClick={() => move(1)}
              ariaLabel="Прокрутить работы вперёд"
            />
          </div>
        </>
      )}
    </div>
  )
}
