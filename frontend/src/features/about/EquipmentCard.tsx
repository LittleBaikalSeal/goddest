import { useRef } from 'react'
import { usePolling } from '../../shared/hooks/usePolling'
import { useDesktop } from '../../shared/hooks/useDesktop'
import { BlurLayers } from '../../shared/ui/BlurLayers'
import { SectionMarquee } from '../../shared/ui/SectionMarquee'
import { CatalogueIntro } from '../../shared/ui/PageHeading'
import { GlassArrows } from '../../shared/ui/glass/GlassArrowButton'
import { AboutCarousel } from './AboutContent'
import laserDetail from './assets/neodymium-detail.webp'
import { drawEquipmentBackdrop } from './equipmentBackdrop'
import { getEquipment, type Equipment } from './equipment'
import './AboutDesktop.css'
import './AboutPage.css'
import './EquipmentCard.css'

const scenes = import.meta.glob<string>('./assets/equipment/*.webp', { eager: true, import: 'default' })
const path = (item: Equipment) => '/equipment/' + item.slug

function EquipmentCard({ item, desktop, detail = false }: { item: Equipment; desktop: boolean; detail?: boolean }) {
  const scene = scenes['./assets/equipment/' + item.slug + '.webp']
  const mobile = scenes['./assets/equipment/' + item.slug + '-mobile.webp']
  const name = detail ? item.title : <a className="equipment-link" draggable={false} href={path(item)}>{item.title}</a>
  const labels = item.tags.length > 0 && <ul className="about-equipment-tags">{item.tags.map(tag => <li key={tag}>{tag}</li>)}</ul>
  const effect = item.effect && <p>{detail && <strong>Эффект</strong>}{item.effect}</p>
  const loading = detail ? 'eager' : 'lazy'

  if (!desktop) return <article>
    <div className="about-machine" data-scene={item.slug}>
      <img src={mobile ?? scene} className={mobile ? 'about-laser' : undefined}
        alt="" loading={loading} decoding="async" draggable={false} />
      <div className="about-fade"><BlurLayers /></div>
    </div>
    <div><h2>{name}</h2>
      {labels}
    </div>
    {effect}
  </article>

  return <article className="about-equipment-card" data-scene={item.slug}>
    <img className="about-equipment-scene" src={detail && item.slug === 'neodymium' ? laserDetail : scene} alt="" width={1920} height={874}
      draggable={false} loading={loading} decoding="async" />
    <div className="about-equipment-copy">
      <div>{labels}<h3>{name}</h3></div>
      {effect}
    </div>
  </article>
}

export function EquipmentCarousel({ ids }: { ids?: string[] }) {
  const desktop = useDesktop()
  const { items, error } = usePolling(getEquipment, 60_000)
  if (!items) return <p role="status">{error ? 'Не удалось загрузить аппараты.' : 'Загружаем аппараты…'}</p>
  const visible = ids ? items.filter(item => ids.includes(item.id)) : items
  if (!visible.length) return null
  const carousel = <AboutCarousel stacked items={visible} drawBackdrop={drawEquipmentBackdrop} label="Оборудование клиники"
    className={desktop ? 'about-equipment about-frame' : 'about-mobile-equipment'}
    renderSlide={item => <EquipmentCard item={item} desktop={desktop} />} />
  if (!ids) return carousel
  return <section className={desktop ? 'about-desktop about-desktop-section' : 'about-mobile-section'}
    aria-label="Аппараты для услуги">
    <SectionMarquee centered title="Аппараты" subtitle="Клиника" />
    {carousel}
  </section>
}

export function EquipmentHero({ item, items }: { item: Equipment; items: Equipment[] }) {
  const background = useRef<HTMLDivElement>(null)
  const desktop = useDesktop()
  const index = items.indexOf(item)
  function move(step: -1 | 1) {
    window.location.assign(path(items[(index + step + items.length) % items.length]))
  }
  return <section className={desktop ? 'about-desktop' : 'about-mobile-section'}>
    <CatalogueIntro title="Аппарат" subtitle="Клиника" spacious={!desktop} />
    <div ref={background} className={desktop ? 'equipment-hero about-frame about-equipment' : 'about-carousel about-mobile-equipment'}>
      <EquipmentCard item={item} desktop={desktop} detail />
      <div className="about-carousel-arrows glass-arrows-scaled">
        <GlassArrows plain backgroundRef={background} drawBackdrop={drawEquipmentBackdrop}
          previousLabel="Предыдущий аппарат" nextLabel="Следующий аппарат" onMove={move} />
      </div>
    </div>
    {!!item.services.length && <nav className="equipment-services" aria-label="Связанные услуги">
      {item.services.map(service => <a key={service.id} href={'/services/' + service.slug}>{service.title}</a>)}
    </nav>}
  </section>
}
