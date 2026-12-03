import { useState } from 'react'
import { filterWidths } from '../data'
import type { Work } from '../types'
import { SectionMarquee } from '../../../shared/ui/SectionMarquee'
import { PortfolioFilters } from './PortfolioFilters'
import { WorksCarousel } from './WorksCarousel'
import './Works.css'
import bookingArrow from '../assets/booking-arrow.svg'

const designCategories = [...filterWidths.keys()]

export function Works({ items, error }: { items: readonly Work[] | null; error: boolean }) {
  const [selectedCategory, setCategory] = useState<string>()

  const categories = [...new Set([...designCategories, ...(items ?? []).map((item) => item.category)])]
  const category = selectedCategory && categories.includes(selectedCategory)
    ? selectedCategory
    : items?.[0]?.category ?? designCategories[0]

  const visible = items?.filter((item) => item.category === category) ?? []

  return (
    <section
      id="works"
      aria-labelledby="works-heading"
      className="works flex flex-col gap-[48px] overflow-hidden my-[128px]"
    >
      <h2 id="works-heading" className="sr-only">
        Работы — до и после
      </h2>

      <SectionMarquee title="Работы" subtitle="До — после" />

      {error && <p role="status" className="px-8 text-center text-black/60">Не удалось обновить работы. Повторим загрузку автоматически.</p>}
      {(items === null && !error) || (items && items.length > 0) ? (
        <>
          {/* Карусель и фильтры */}
          <div className="works-gallery flex flex-col gap-[24px]">
            <div className="works-filters flex justify-center px-8">
              <PortfolioFilters
                categories={categories}
                active={category}
                onChange={setCategory}
              />
            </div>
            <WorksCarousel key={items === null ? undefined : category} items={visible} loading={items === null} />
          </div>

          {/* Нижний блок */}
          <div className="works-footer flex items-center justify-between gap-[75px] px-8">
            <p className="max-w-[540px] text-[18px] font-normal leading-[26px] text-[#1F1F1F]/60">
              Профессиональное обучение и детальное знание человеческого тела
            </p>

            <div
              className="flex shrink-0 gap-[8px]"
              aria-label="Действия с работами"
            >
              <a
                href="#works"
                className="flex h-[56px] w-[211px] items-center justify-center rounded-full border border-[#1F1F1F] text-[16px] font-semibold tracking-[0.2px] text-[#1F1F1F] transition-colors hover:bg-black/5 focus-visible:outline-2 focus-visible:outline-offset-4"
              >
                Смотреть работы
              </a>

              <a
                href="#booking"
                className="flex h-[56px] w-[207px] items-center justify-between rounded-full bg-[#1F1F1F] pl-[32px] pr-[2px] text-[16px] font-semibold tracking-[0.2px] text-white focus-visible:outline-2 focus-visible:outline-offset-4"
              >
                <span>Записаться</span>
                <span className="flex size-[52px] shrink-0 items-center justify-center rounded-full bg-white text-[#1F1F1F]">
                  <img src={bookingArrow} alt="" />
                </span>
              </a>
            </div>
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
