import type { Ref } from 'react'

type CategoryFiltersProps = {
  ref?: Ref<HTMLDivElement>
  label: string
  categories: readonly string[]
  getLabel?: (category: string) => string
  active: string
  onChange: (category: string) => void
}

export function CategoryFilters({
  ref,
  label,
  getLabel,
  categories,
  active,
  onChange,
}: CategoryFiltersProps) {
  return (
    <div
      ref={ref}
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
              text-center text-figma-button-medium leading-figma-button-medium sm:text-figma-button-large sm:leading-figma-button-large
              font-semibold tracking-figma-button-large uppercase
              button-feedback
              focus-visible:outline-2
              focus-visible:outline-offset-2
              focus-visible:outline-primary-dark
              ${
                isActive
                  ? 'button-feedback-dark border-primary-dark bg-primary-dark text-primary-white'
                  : 'border-primary-dark bg-transparent text-primary-dark'
              }
            `}
          >
            {getLabel ? getLabel(category) : category}
          </button>
        )
      })}
    </div>
  )
}
