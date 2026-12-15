import { useRef, useState } from 'react'
import { useCarouselDrag } from '../../../shared/hooks/useCarouselDrag'
import { SectionActions } from '../../../shared/ui/SectionActions'
import { GlassArrowButton } from '../../../shared/ui/glass/GlassArrowButton'
import type { Work } from '../types'
import { BeforeAfterSlider } from './BeforeAfterSlider'
import { drawWorksBackdrop } from './drawWorksBackdrop'

const PAGE_SIZE = 4

// Two offscreen positions let the side previews slide in and out with the centre card.
const positions = [0, -1, 1, -2, 2]

// Interpolate between the centre and side poses from Figma 4862:57923.
function cardTransform(offset: number) {
  const tilt = Math.max(-1, Math.min(1, offset))
  const x = offset * (offset < 0 ? 1020.85 : 1022.15)
  const scale = 1 + .142559 * Math.abs(tilt)
  return `translate(-50%, -50%) translateX(${x}em) rotateY(${-20 * tilt}deg) scale(${scale})`
}

export function WorksCarousel({ items, loading, showDetails = false, showcase = false }: { showcase?: boolean; items: readonly Work[]; loading: boolean; showDetails?: boolean }) {
  const count = items.length
  const totalPages = Math.max(1, showcase ? count : Math.ceil(count / PAGE_SIZE))
  const [page, setPage] = useState(0)
  const [comparisons, setComparisons] = useState<Record<string, number>>({})
  const { deck, position, align } = useCarouselDrag(showcase ? count : 0, () => -.2, {
    wheelSmoothingMs: 52,
    wheelIdleMs: 120,
    duration: 420,
  })
  const active = showcase && count > 1 ? Math.round(position) : page
  const grid = useRef<HTMLUListElement>(null)

  const wrap = (index: number) => ((index % totalPages) + totalPages) % totalPages
  const currentPage = wrap(active)
  const visibleItems = showcase && count > 1
    ? positions.map(offset => items[wrap(active + offset)])
    : items.slice(currentPage * PAGE_SIZE, currentPage * PAGE_SIZE + PAGE_SIZE)

  function turn(direction: -1 | 1) {
    if (totalPages <= 1) return
    if (showcase) align(active + direction)
    else setPage(prev => prev + direction)
  }

  return (
    <div ref={deck} className="works-carousel-frame relative">
      <ul
        ref={grid}
        id="works-carousel"
        aria-label="Фотографии до и после процедур"
        className="works-grid"
        tabIndex={totalPages > 1 ? 0 : undefined}
        onKeyDown={(event) => {
          if (event.target !== event.currentTarget || totalPages <= 1) return
          if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
            event.preventDefault()
            turn(event.key === 'ArrowLeft' ? -1 : 1)
          }
        }}
      >
        {visibleItems.map((item, index) => (
          <li
            key={showcase ? active + positions[index] : item.id}
            className="works-card"
            inert={showcase && index !== 0}
            style={showcase && count > 1 ? { transform: cardTransform(active + positions[index] - position) } : undefined}
          >
            <BeforeAfterSlider
              before={item.before}
              after={item.after}
              title={item.service || item.title}
              lazy={false}
              comparison={comparisons[item.id] ?? 50}
              onComparisonChange={(value) => setComparisons((previous) => ({ ...previous, [item.id]: value }))}
              liveGlass={false}
              preview={showcase && index !== 0}
              variant={showcase ? 'showcase' : 'grid'}
            />
            {showDetails && <div className="works-card-actions">
              <SectionActions title={item.service || item.title} description={item.description || item.title} />
            </div>}
          </li>
        ))}
      </ul>
      {count === 0 && (
        <p role="status" data-loading={loading} className="works-empty flex items-center justify-center px-8 text-center text-[#1f1f1f]/60">
          {loading ? 'Загружаем работы…' : 'Работы в этой категории скоро появятся.'}
        </p>
      )}
      {totalPages > 1 && (
        <>
          <p aria-live="polite" className="sr-only">
            Страница {currentPage + 1} из {totalPages}
          </p>
          <div className="works-carousel-controls pointer-events-none absolute inset-x-0 top-1/2 flex -translate-y-1/2 justify-between">
            <GlassArrowButton
              backgroundRef={grid}
              drawBackdrop={drawWorksBackdrop}
              direction="left"
              onClick={() => turn(-1)}
              ariaLabel="Предыдущие работы"
            />
            <GlassArrowButton
              backgroundRef={grid}
              drawBackdrop={drawWorksBackdrop}
              direction="right"
              onClick={() => turn(1)}
              ariaLabel="Следующие работы"
            />
          </div>
        </>
      )}
    </div>
  )
}
