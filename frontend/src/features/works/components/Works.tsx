import { useDesktop } from '../../../shared/hooks/useDesktop'
import { MobileCarousel } from '../../../shared/ui/MobileCarousel'
import { BeforeAfterSlider } from './BeforeAfterSlider'
import { InteriorLink } from '../../../shared/ui/InteriorLink'
import { useState } from 'react'
import { designCategories, workCategoryLabel } from '../data'
import { usePublishedWorks } from '../usePublishedWorks'
import { SectionMarquee } from '../../../shared/ui/SectionMarquee'
import { CategoryFilters } from '../../../shared/ui/CategoryFilters'
import { WorksCarousel } from './WorksCarousel'
import './Works.css'

export function Works({ showcase = false, serviceId, hideEmpty = false }: {
  showcase?: boolean; serviceId?: string; hideEmpty?: boolean
}) {
  const desktop = useDesktop()
  const mobile = showcase && !desktop
  const { items, error } = usePublishedWorks(serviceId)
  const [selectedCategory, setCategory] = useState<string>()
  if (hideEmpty && !items?.length && !error) return null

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
          {mobile && !items ? <p className="flex h-[560px] items-center justify-center" role="status">Загружаем работы…</p> : mobile ? (
            <MobileCarousel items={items ?? []} href="/works" label="Все работы" previous="Предыдущая работа" next="Следующая работа">
              {(item, active) => (
                <BeforeAfterSlider before={item.before} after={item.after} title={item.service || item.title}
                  variant="vertical" preview={!active} liveGlass={false} />
              )}
            </MobileCarousel>
          ) : <div className="works-gallery flex flex-col gap-figma-xl">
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
          </div>}

          <div className="works-footer flex items-center justify-between gap-8">
            <p className={`max-w-[540px] uppercase text-primary-dark/60 ${mobile ? 'type-caption-regular whitespace-pre-wrap' : 'text-base font-normal leading-6'}`}>
              Профессиональное  обучение и детальное знание  человеческого тела
            </p>

            {!mobile && <InteriorLink href="/works" className="interior-button-fixed shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4"
            >
              Смотреть все работы
            </InteriorLink>}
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
