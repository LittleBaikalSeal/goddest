import { filterWidths } from '../data'

type PortfolioFiltersProps = {
  categories: string[]
  active: string
  onChange: (category: string) => void
}

export function PortfolioFilters({
  categories,
  active,
  onChange,
}: PortfolioFiltersProps) {
  return (
    <div
      role="group"
      aria-label="Категории работ"
      className="flex w-full flex-wrap justify-center items-start gap-[12px]"
    >
      {categories.map((category) => {
        const isActive = active === category

        return (
          <button
            key={category}
            type="button"
            style={{ width: filterWidths.get(category) }}
            aria-pressed={isActive}
            onClick={() => onChange(category)}
            className={`
              inline-flex h-[42px] shrink-0
              items-center justify-center
              rounded-full border ${filterWidths.has(category) ? 'px-3' : 'px-8'}
              text-[14px] leading-[18px]
              font-medium tracking-[0.2px]
              transition-colors
              focus-visible:outline-2
              focus-visible:outline-offset-2
              focus-visible:outline-[#1F1F1F]
              ${
                isActive
                  ? 'border-[#1F1F1F] bg-[#1F1F1F] text-white'
                  : 'border-[#1F1F1F] bg-transparent text-[#1F1F1F] hover:bg-black/5'
              }
            `}
          >
            {category === 'all' ? 'Все работы' : category}
          </button>
        )
      })}
    </div>
  )
}
