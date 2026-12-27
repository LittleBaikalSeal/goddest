import { useRef } from 'react'
import { usePolling } from '../../shared/hooks/usePolling'
import { useDesktop } from '../../shared/hooks/useDesktop'
import { BlurLayers } from '../../shared/ui/BlurLayers'
import { SectionMarquee } from '../../shared/ui/SectionMarquee'
import { CatalogueIntro } from '../../shared/ui/PageHeading'
import { GlassArrows } from '../../shared/ui/glass/GlassArrowButton'
import { AboutCarousel } from './AboutContent'
import { drawEquipmentBackdrop } from './equipmentBackdrop'
import { equipmentScene } from './equipmentScene'
import { getEquipment, type Equipment } from './equipment'
import './AboutDesktop.css'
import './AboutPage.css'
import './EquipmentCard.css'

const path = (item: Equipment) => '/equipment/' + item.slug

// Position within the shared machine frame, in percent (x, y, width, height).
const crops: Record<string, number[]> = {
  'neodymium': [0, 14.04, 100, 99.5],
  'velashape': [6.05, 0.79, 95.7, 103.08],
  'aroma': [12.39, 0, 75.28, 100],
  'clion': [4.71, -5.8, 101.26, 163.62],
  'candela-single': [18.69, 2.54, 76.4, 109.45],
  'candela': [0, 0, 100, 100],
  'cortexil': [0, 31.02, 100.04, 68.95],
  'revixan': [-5.72, -32.14, 105.72, 146.23],
  'iplaser': [15.23, 13.22, 80.5, 86.71],
  'spa': [0, 0, 100, 100],
  'rsl': [13.66, -0.04, 81.13, 100.04],
  'spectrum': [18.22, 5.98, 69.46, 93.98],
  'inmode': [17.97, 1.87, 71.66, 106.16],
  'xingcet': [20.81, -1.85, 55.64, 96.89],
  'pacer': [23.88, 4.95, 55.85, 116.67],
}

const mobileCrops: Record<string, number[]> = {
  'velashape': [7.92, 6.89, 78.4, 98.13],
  'aroma': [8.86, 5.73, 71.04, 94.37],
  'clion': [-1.714, 1.52, 100, 100],
  'candela-single': [13.81, 7.97, 76.4, 109.45],
  'cortexil': [12.99, 32.41, 108.79, 74.98],
  'revixan': [10.19, 0.32, 72.11, 99.75],
  'iplaser': [12.98, 4.15, 80.5, 86.71],
  'rsl': [3.03, 5.27, 76.82, 94.73],
  'spectrum': [5.84, 13.71, 63.74, 86.24],
  'inmode': [6.96, 12.69, 58.85, 87.17],
  'xingcet': [8.35, 11.74, 51.25, 89.26],
  'pacer': [9.41, 4.88, 51.79, 108.2],
}

// Only shorten known model names. Other parenthetical notes belong to the full title.
const mobileModels: Record<string, string> = {
  velashape: 'VelaShape',
  cortexil: 'Cortexil PRP',
  rsl: 'RSL',
  revixan: 'Revixan Duo Light',
  spectrum: 'KN Spectrum',
  inmode: 'InMode / Lumecca',
  pacer: 'Pacer One',
}

function mobileCardTitle({ slug, title }: Equipment) {
  if (slug === 'candela' && title === 'Токопроводящие перчатки БЭМ') return 'БЭМ'
  const model = title.match(/^[^()]+\(([^()]+)\)$/)?.[1]
  if (!model) return title
  if ((slug === 'candela-single' && model === 'Candela') || (slug === 'xingcet' && model === 'XINGCET')) {
    return title.replace('(' + model + ')', model)
  }
  return mobileModels[slug] === model ? model : title
}

function EquipmentCard({ item, desktop, detail = false }: { item: Equipment; desktop: boolean; detail?: boolean }) {
  const scene = equipmentScene(item.slug,desktop)
  const crop = desktop ? crops[item.slug] : mobileCrops[item.slug] ?? crops[item.slug]
  const [left, top, width, height] = (crop ?? [0, 0, 100, 100]).map(value => value + '%')
  const compact = !desktop && !detail
  const procedure = compact && item.slug === 'clion' && item.tags.length === 1 &&
    item.tags[0] === 'Лазерная биоревитализация' ? item.tags[0] : undefined
  const labels = !procedure && item.tags.length > 0 && <ul className="about-equipment-tags">
    {item.tags.map(tag => <li key={tag}>{tag}</li>)}
  </ul>
  const Title = desktop ? 'h3' : 'h2'
  return <article className="about-equipment-card" data-scene={item.slug}>
    <div className="about-machine">
      <div className="about-machine-frame">
        <img className="about-equipment-scene" style={{ left, top, width, height }} src={scene} alt=""
          draggable={false} loading={detail ? 'eager' : 'lazy'} decoding="async" />
      </div>
    </div>
    <div className="equipment-mist"><BlurLayers smooth /></div>
    <div className="about-equipment-copy">
      <div>
        {desktop && labels}
        <Title>{compact ? mobileCardTitle(item) : item.title}{procedure && ' ' + procedure}</Title>
        {!desktop && labels}
      </div>
      {item.effect && <p>{detail && <strong>Эффект</strong>}{item.effect}</p>}
    </div>
    {!detail && <a className={desktop ? 'equipment-link button-feedback button-feedback-dark' : 'equipment-link'}
      href={path(item)} aria-label={'Подробнее об аппарате «' + item.title + '»'} draggable={false}>
      {desktop && 'Подробнее'}
    </a>}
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
  </section>
}
