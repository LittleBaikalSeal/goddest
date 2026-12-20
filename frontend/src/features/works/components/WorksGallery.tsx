import { matchesSearch, searchText } from '../../../../../shared/search.mjs'
import { useCatalogueSearch } from '../../../shared/hooks/useCatalogueSearch'
import { useLayoutEffect, useRef, useState } from 'react'
import { useDesktop } from '../../../shared/hooks/useDesktop'
import { CatalogueIntro } from '../../../shared/ui/PageHeading'
import { CatalogueMessage, CatalogueToolbar } from '../../../shared/ui/CatalogueToolbar'
import type { Category } from '../../services'
import type { Work } from '../types'
import { usePublishedWorks } from '../usePublishedWorks'
import { WorksCarousel } from './WorksCarousel'
import { BeforeAfterSlider } from './BeforeAfterSlider'
import { MobileCarousel } from '../../../shared/ui/MobileCarousel'
import { DetailsDialog } from '../../../shared/ui/SectionActions'
import { CategoryFilters } from '../../../shared/ui/CategoryFilters'
import './WorksGallery.css'

export function WorksGallery({ categories }: { categories: Category[] }) {
  const desktop = useDesktop()
  const { items, error } = usePublishedWorks()
  const gallery = useRef<HTMLElement>(null)
  const { category, setCategory, query, setQuery, terms } = useCatalogueSearch(
    items?.[0]?.categoryId ?? categories[0]?.id ?? '',
  )
  const visible = (items ?? []).filter(item => (!category || item.categoryId === category) &&
    (!terms.length || matchesSearch(searchText(item.title, item.category, item.service, item.description), terms)))
  const resultsKey = category + terms.join(' ')

  // The first published work may belong to a category beyond the visible tabs.
  useLayoutEffect(() => {
    if (desktop || !gallery.current) return
    const active = gallery.current.querySelector('[aria-pressed=true]')
    const tabs = active?.parentElement
    if (!active || !tabs) return
    const button = active.getBoundingClientRect()
    const strip = gallery.current.getBoundingClientRect()
    if (button.right > strip.right) tabs.scrollLeft += button.right - strip.right
    else if (button.left < strip.left) tabs.scrollLeft += button.left - strip.left
  }, [category, desktop])

  return (
    <>
      <CatalogueIntro spacious title="Работы" subtitle="До - после" description="Реальные результаты наших пациентов" />
      <section ref={gallery} className="catalogue-content works-catalogue" aria-label="Фотографии работ" aria-busy={items === null && !error}>
        <CatalogueToolbar label="Найти работу" query={query} onChange={setQuery}>
          <CategoryFilters label="Категории работ" getLabel={id => categories.find(c => c.id === id)!.title} categories={categories.map(c => c.id)} active={category} onChange={setCategory} />
        </CatalogueToolbar>
        {error && <CatalogueMessage>Не удалось обновить работы. Повторим загрузку автоматически.</CatalogueMessage>}
        {visible.length > 0 && (desktop ? (
          <WorksCarousel key={resultsKey} items={visible} loading={false} catalogue />
        ) : (
          <MobileWorks key={resultsKey} items={visible} />
        ))}
        {!visible.length && !error && <CatalogueMessage>{items === null ? 'Загружаем работы…' :
          terms.length ? 'По вашему запросу работ не найдено.' : 'Работы в этой категории скоро появятся.'}</CatalogueMessage>}
        {/* Reserve the first row until we know whether the catalogue has any works. */}
        {desktop && items === null && !error && (
          <div className="works-grid" aria-hidden="true">
            <div className="before-after" data-variant="grid" />
            <div className="before-after" data-variant="grid" />
          </div>
        )}
      </section>
    </>
  )
}

function MobileWorks({ items }: { items: Work[] }) {
  const details = useRef<HTMLDialogElement>(null)
  // The looping track can render the same work in more than one position.
  const [comparisons, setComparisons] = useState<Record<string, number>>({})
  return (
    <MobileCarousel items={items} paginationLabel="Страницы галереи">
      {(work, active) => {
        const title = work.service || work.title
        return (
          <div className="works-comparison relative" key={work.id}>
            {active && <>
              <button type="button" className="button-feedback absolute inset-0 cursor-pointer rounded-figma-2xl" aria-haspopup="dialog"
                aria-label={`Подробнее о работе: ${work.title}`} onClick={() => details.current?.showModal()} />
              <DetailsDialog ref={details} title={title} description={work.description || (work.service ? work.title : undefined)} />
            </>}
            <BeforeAfterSlider before={work.before} after={work.after} title={title} liveGlass={false}
              lazy={!active} variant="vertical" preview={!active} comparison={comparisons[work.id] ?? 54}
              onComparisonChange={value => setComparisons(previous => ({ ...previous, [work.id]: value }))} />
          </div>
        )
      }}
    </MobileCarousel>
  )
}
