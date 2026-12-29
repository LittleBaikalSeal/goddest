import { useDesktop } from '../../../shared/hooks/useDesktop'
import { MobileCarousel } from '../../../shared/ui/MobileCarousel'
import { BeforeAfterSlider } from './BeforeAfterSlider'
import { InteriorLink } from '../../../shared/ui/InteriorLink'
import { useState } from 'react'
import { useServices } from '../../services'
import { workDirections } from '../data'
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
  const services = useServices()
  const [selected, setSelected] = useState('')
  if (hideEmpty && !items?.length && !error) return null

  const directions = workDirections(items, services)
  const direction = directions.has(selected) ? selected : ''
  const visible = items?.filter(item => !direction || item.serviceIds.includes(direction)) ?? []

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
            {!showcase && directions.size > 0 && <div className="works-filters flex justify-center">
              <CategoryFilters
                label="Категории работ"
                getLabel={id => directions.get(id) ?? 'Все'}
                categories={['', ...directions.keys()]}
                active={direction}
                onChange={setSelected}
              />
            </div>}
            <WorksCarousel showcase={showcase} key={items === null ? undefined : direction} items={showcase ? items ?? [] : visible} loading={items === null} />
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
