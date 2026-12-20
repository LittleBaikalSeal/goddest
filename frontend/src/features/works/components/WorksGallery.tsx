import { matchesSearch, searchText } from '../../../../../shared/search.mjs'
import { useCatalogueSearch } from '../../../shared/hooks/useCatalogueSearch'
import { useDesktop } from '../../../shared/hooks/useDesktop'
import { useState } from 'react'
import { CatalogueIntro, PageHeading } from '../../../shared/ui/PageHeading'
import { CatalogueMessage, CatalogueToolbar } from '../../../shared/ui/CatalogueToolbar'
import type { Category } from '../../services'
import type { Work } from '../types'
import { usePublishedWorks } from '../usePublishedWorks'
import { WorksCarousel } from './WorksCarousel'
import { BeforeAfterSlider } from './BeforeAfterSlider'
import { FramedPhoto } from './FramedPhoto'
import { CategoryFilters } from '../../../shared/ui/CategoryFilters'
import './WorksGallery.css'


export function WorksGallery({ categories }: { categories: Category[] }) {
  const desktop = useDesktop()
  const { items, error } = usePublishedWorks()
  const [selectedWork, setWork] = useState<string>()
  const { category, setCategory, query, setQuery, terms } = useCatalogueSearch(
    items?.[0]?.categoryId ?? categories[0]?.id ?? '',
  )
  const visible = (items ?? []).filter(item => (!category || item.categoryId === category) &&
    (!terms.length || matchesSearch(searchText(item.title, item.category, item.service, item.description), terms)))
  const featured = visible.find(item => item.id === selectedWork) ?? visible[0]
  const previews = visible.filter(item => item !== featured)
  const detailTitle = featured?.service || featured?.title

  return (
    <>
      {desktop ? <CatalogueIntro spacious title="Работы" subtitle="До - после" description="Реальные результаты наших пациентов" /> : <PageHeading title="Работы" subtitle="До — после" />}
      <section className="catalogue-content works-catalogue" aria-label="Фотографии работ">
        <CatalogueToolbar label="Найти работу" query={query} onChange={setQuery}>
          <CategoryFilters label="Категории работ" getLabel={id => categories.find(c => c.id === id)!.title} categories={categories.map(c => c.id)} active={category} onChange={setCategory} />
        </CatalogueToolbar>
        {error && <CatalogueMessage>Не удалось обновить работы. Повторим загрузку автоматически.</CatalogueMessage>}
        {featured && desktop && <WorksCarousel key={category + terms.join(' ')} items={visible} loading={false} catalogue />}
        {featured && !desktop && (
          <>
            <div className="works-catalogue-feature" data-previews={Math.min(previews.length, 2)}>
              <div className="works-catalogue-details" key={featured.id}>
                <Comparison work={featured} />
                <dl>
                  <div><dt>Что сделали</dt><dd>{featured.description || featured.title}</dd></div>
                  {featured.service && <div><dt>Услуга</dt><dd>{featured.service}</dd></div>}
                </dl>
              </div>
              {previews.slice(0, 2).map(item => (
                <button className="works-catalogue-preview media-feedback" key={item.id} type="button" onClick={() => setWork(item.id)}
                  aria-label={`Подробнее о работе: ${item.service || item.title}`}>
                  {typeof item.after === 'string'
                    ? <img src={item.after} alt="" loading="lazy" />
                    : <FramedPhoto photo={item.after} alt="" lazy />}
                </button>
              ))}
            </div>
            {previews.length > 2 && <ul className="works-catalogue-grid" aria-label="Другие работы">
              {previews.slice(2).map(item => <li key={item.id}><Comparison work={item} /></li>)}
            </ul>}
            <p className="sr-only" aria-live="polite">{detailTitle}</p>
          </>
        )}
        {!featured && !error && <CatalogueMessage>{items === null ? 'Загружаем работы…' :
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

function Comparison({ work }: { work: Work }) {
  return <BeforeAfterSlider before={work.before} after={work.after} title={work.service || work.title} liveGlass={false} />
}
