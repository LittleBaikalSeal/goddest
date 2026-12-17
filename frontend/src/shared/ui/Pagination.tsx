import chevron from '../assets/chevron-up.svg'
import './Pagination.css'

type PaginationProps = {
  label: string
  page: number
  pageCount: number
  onChange: (page: number) => void
  variant?: 'default' | 'compact'
}

export function Pagination({ label, page, pageCount, onChange, variant = 'default' }: PaginationProps) {
  if (pageCount < 2) return null

  return (
    <nav className="pagination" data-variant={variant} aria-label={label}>
      <button type="button" aria-label="Предыдущая страница" disabled={page === 1} onClick={() => onChange(page - 1)}>
        {variant !== 'compact' && <img src={chevron} alt="" className="-rotate-90" />}
      </button>
      <div>
        {Array.from({ length: pageCount }, (_, index) => {
          const number = index + 1
          return <button key={number} type="button" aria-label={`Страница ${number}`}
            aria-current={page === number ? 'page' : undefined}
            onClick={() => onChange(number)}>{String(number).padStart(2, '0')}</button>
        })}
      </div>
      <button type="button" aria-label="Следующая страница" disabled={page === pageCount} onClick={() => onChange(page + 1)}>
        {variant !== 'compact' && <img src={chevron} alt="" className="rotate-90" />}
      </button>
    </nav>
  )
}
