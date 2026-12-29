import { matchesSearch, searchText } from '../../../../../shared/search.mjs'
import { useCatalogueSearch } from '../../../shared/hooks/useCatalogueSearch'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useDesktop } from '../../../shared/hooks/useDesktop'
import { CatalogueIntro } from '../../../shared/ui/PageHeading'
import { CatalogueMessage, CatalogueToolbar } from '../../../shared/ui/CatalogueToolbar'
import { workDirections } from '../data'
import type { Service } from '../../services'
import type { Work } from '../types'
import { usePublishedWorks } from '../usePublishedWorks'
import { WorksCarousel } from './WorksCarousel'
import { BeforeAfterSlider } from './BeforeAfterSlider'
import { MobileCarousel } from '../../../shared/ui/MobileCarousel'
import { DetailsDialog } from '../../../shared/ui/SectionActions'
import { CategoryFilters } from '../../../shared/ui/CategoryFilters'
import './WorksGallery.css'

export function WorksGallery({ services }: { services: Service[] }) {
  const desktop = useDesktop()
  const { items, error } = usePublishedWorks()
  const gallery = useRef<HTMLElement>(null)
  const filters = useRef<HTMLDivElement>(null)
  const { category: selected, setCategory, query, setQuery, terms } = useCatalogueSearch('')
  const matches = (items ?? []).filter(item =>
    !terms.length || matchesSearch(searchText(item.title, item.category, item.service, item.description), terms))
  const directions = workDirections(matches, services)
  const category = directions.has(selected) ? selected : ''
  const visible = matches.filter(item => !category || item.serviceIds.includes(category))
  const resultsKey = category + terms.join(' ')

  useEffect(() => {
    const tabs = filters.current
    if (!desktop || !tabs) return

    const scrollFilters = (event: WheelEvent) => {
      if (!event.cancelable || event.defaultPrevented || event.ctrlKey || event.shiftKey || event.deltaX) return
      const unit = event.deltaMode === WheelEvent.DOM_DELTA_PAGE ? tabs.clientWidth
        : event.deltaMode === WheelEvent.DOM_DELTA_LINE ? 16 : 1
      const start = tabs.scrollLeft
      tabs.scrollLeft += event.deltaY * unit
      if (tabs.scrollLeft !== start) event.preventDefault()
    }

    tabs.addEventListener('wheel', scrollFilters, { passive: false })
    return () => tabs.removeEventListener('wheel', scrollFilters)
  }, [desktop, directions.size])

  useLayoutEffect(() => {
    if (desktop || !gallery.current) return
    const tabs = filters.current
    const active = tabs?.querySelector('[aria-pressed=true]')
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
          {directions.size > 0 && <CategoryFilters ref={filters} label="Категории работ"
            getLabel={id => directions.get(id) ?? 'Все'} categories={['', ...directions.keys()]}
            active={category} onChange={setCategory} />}
        </CatalogueToolbar>
        {error && <CatalogueMessage>Не удалось обновить работы. Повторим загрузку автоматически.</CatalogueMessage>}
        {visible.length > 0 && (desktop ? (
          <WorksCarousel key={resultsKey} items={visible} loading={false} catalogue />
        ) : (
          <MobileWorks key={resultsKey} items={visible} />
        ))}
        {!visible.length && !error && <CatalogueMessage>{items === null ? 'Загружаем работы…' :
          terms.length ? 'По вашему запросу работ не найдено.' : 'Фотографии работ скоро появятся.'}</CatalogueMessage>}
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
  const trigger = useRef<HTMLButtonElement>(null)
  const [selected, setSelected] = useState<{ title: string; description?: string }>()
  // The looping track can render the same work in more than one position.
  const [comparisons, setComparisons] = useState<Record<string, number>>({})

  // A step already in progress can replace the opener while the dialog is visible.
  useLayoutEffect(() => {
    const dialog = details.current
    if (!selected || !dialog) return
    function close() {
      if (details.current?.open) return
      setSelected(undefined)
      trigger.current?.focus({ preventScroll: true })
    }
    dialog.addEventListener('close', close)
    dialog.showModal()
    return () => dialog.removeEventListener('close', close)
  }, [selected])

  return <>
    <MobileCarousel items={items} paginationLabel="Страницы галереи">
      {(work, active) => {
        const title = work.service || work.title
        const description = work.description || (work.service ? work.title : undefined)
        return (
          <div className="works-comparison relative" key={work.id}>
            {active && <button ref={trigger} type="button" className="button-feedback absolute inset-0 cursor-pointer rounded-figma-2xl" aria-haspopup="dialog"
              aria-label={`Подробнее о работе: ${work.title}`} onClick={() => setSelected({ title, description })} />}
            <BeforeAfterSlider before={work.before} after={work.after} title={title} liveGlass={false}
              lazy={!active} variant="vertical" preview={!active} comparison={comparisons[work.id] ?? 54}
              onComparisonChange={value => setComparisons(previous => ({ ...previous, [work.id]: value }))} />
          </div>
        )
      }}
    </MobileCarousel>
    {selected && <DetailsDialog ref={details} {...selected} />}
  </>
}
