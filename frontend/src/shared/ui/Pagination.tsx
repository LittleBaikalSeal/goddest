import { Fragment } from 'react'
import chevron from '../assets/chevron-up.svg'
import './Pagination.css'

type PaginationProps = {
  label: string
  page: number
  pageCount: number
  onChange: (page: number, direction?: -1 | 1) => void
  loop?: boolean
  compact?: boolean
}

export function Pagination({ label, page, pageCount, onChange, loop = false, compact = false }: PaginationProps) {
  if (pageCount < 2) return null
  const pages = compact && pageCount > 3
    ? [1, Math.max(2, Math.min(page, pageCount - 1)), pageCount]
    : pageCount <= 5
    ? Array.from({ length: pageCount }, (_, index) => index + 1)
    : [1, ...[page - 1, page, page + 1].filter(number => number > 1 && number < pageCount), pageCount]

  return (
    <nav className="pagination" data-compact={compact || undefined} aria-label={label}>
      <button className="button-feedback" type="button" aria-label="Предыдущая страница" disabled={!loop && page === 1}
        onClick={() => onChange(page === 1 ? pageCount : page - 1, -1)}>
        <img src={chevron} alt="" className="-rotate-90" />
      </button>
      <div>
        {pages.map((number, index) => (
          <Fragment key={number}>
            {index > 0 && number - pages[index - 1] > 1 && <span aria-hidden="true">…</span>}
            <button type="button" aria-label={`Страница ${number}`}
              className={page === number ? 'button-feedback button-feedback-dark' : 'button-feedback'}
              aria-current={page === number ? 'page' : undefined}
              onClick={() => onChange(number)}>{String(number).padStart(2, '0')}</button>
          </Fragment>
        ))}
      </div>
      <button className="button-feedback" type="button" aria-label="Следующая страница" disabled={!loop && page === pageCount}
        onClick={() => onChange(page === pageCount ? 1 : page + 1, 1)}>
        <img src={chevron} alt="" className="rotate-90" />
      </button>
    </nav>
  )
}
