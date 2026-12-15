type PortfolioFiltersProps = {
  label?: string
  categories: string[]
  active: string
  onChange: (category: string) => void
}

export function PortfolioFilters({
  label = 'Категории работ',
  categories,
  active,
  onChange,
}: PortfolioFiltersProps) {
  return (
    <div
      role="group"
      aria-label={label}
      className="flex w-full flex-wrap items-start justify-center gap-2 sm:gap-3"
    >
      {categories.map((category) => {
        const isActive = active === category

        return (
          <button
            key={category}
            type="button"
            aria-pressed={isActive}
            onClick={() => onChange(category)}
            className={`
              inline-flex min-h-[42px] max-w-full shrink-0 cursor-pointer
              items-center justify-center
              rounded-full border px-5 py-2.5 sm:px-8
              text-center text-[14px] leading-[18px] sm:text-[16px] sm:leading-[20px]
              font-semibold tracking-[0.2px] uppercase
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
