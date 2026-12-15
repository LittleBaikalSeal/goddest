import { useState } from 'react'
import { filterWidths, workCategoryLabel } from '../data'
import { usePublishedWorks } from '../usePublishedWorks'
import { SectionMarquee } from '../../../shared/ui/SectionMarquee'
import { CategoryFilters } from '../../../shared/ui/CategoryFilters'
import { WorksCarousel } from './WorksCarousel'
import './Works.css'

const designCategories = [...filterWidths.keys()]

export function Works({ showcase = false }: { showcase?: boolean }) {
  const { items, error } = usePublishedWorks()
  const [selectedCategory, setCategory] = useState<string>()

  const categories = [...new Set([...designCategories, ...(items ?? []).map((item) => item.category)])]
  const category = selectedCategory && categories.includes(selectedCategory)
    ? selectedCategory
    : items?.[0]?.category ?? designCategories[0]

  const visible = items?.filter((item) => item.category === category) ?? []

  return (
    <section
      id="works"
      data-showcase={showcase}
      aria-labelledby="works-heading"
      className="works flex flex-col gap-figma-5xl overflow-hidden"
    >
      <h2 id="works-heading" className="sr-only">
        Работы — до и после
      </h2>

      <SectionMarquee centered title="Работы" subtitle="До — после" />

      {error && <p role="status" className="px-8 text-center text-black/60">Не удалось обновить работы. Повторим загрузку автоматически.</p>}
      {(items === null && !error) || (items && items.length > 0) ? (
        <>
          <div className="works-gallery flex flex-col gap-figma-xl">
            {!showcase && <div className="works-filters flex justify-center">
              <CategoryFilters
                label="Категории работ"
                getLabel={workCategoryLabel}
                categories={categories}
                active={category}
                onChange={setCategory}
              />
            </div>}
            <WorksCarousel showcase={showcase} key={items === null ? undefined : category} items={showcase ? items ?? [] : visible} loading={items === null} />
          </div>

          <div className="works-footer flex items-center justify-between gap-8">
            <p className="max-w-[540px] text-base font-normal leading-6 uppercase text-[#1F1F1F]/60">
              Профессиональное обучение и детальное знание человеческого тела
            </p>

            <a
              href="/works"
              className="flex h-[56px] shrink-0 items-center justify-center rounded-full border border-primary-dark px-8 text-base font-semibold leading-5 tracking-[0.2px] uppercase text-primary-dark transition-colors hover:bg-black/5 focus-visible:outline-2 focus-visible:outline-offset-4"
            >
              Смотреть все работы
            </a>
          </div>
        </>
      ) : items?.length === 0 ? (
        <p className="px-8 py-16 text-center text-black/60">
          Фотографии работ скоро появятся.
        </p>
      ) : null}
    </section>
  )
}
