import { BlurLayers } from '../../shared/ui/BlurLayers'
import { useRef, type ReactNode } from 'react'
import { CatalogueIntro } from '../../shared/ui/PageHeading'
import { SectionMarquee } from '../../shared/ui/SectionMarquee'
import { InteriorLink } from '../../shared/ui/InteriorLink'
import { GlassArrowButton } from '../../shared/ui/glass/GlassArrowButton'
import {
  careArtwork, educationArtwork, equipment, equipmentDescription, equipmentTags, teamArtwork,
  type Artwork, type Equipment,
} from './desktopData'
import { AboutCarousel, CareHeading, Diplomas, EducationText } from './AboutContent'
import './AboutDesktop.css'

function AboutArtwork({ artwork, eager = false }: { artwork: Artwork; eager?: boolean }) {
  const { src, frame: [left, top, width, height], crop, rotation = 0, opacity } = artwork
  return <div className="about-artwork" aria-hidden="true" style={{
    left: `${left}em`, top: `${top}em`, width: `${width}em`, height: `${height}em`,
    rotate: `${rotation}deg`, opacity, scale: artwork.mirror ? '-1 1' : undefined,
    filter: artwork.grayscale ? 'grayscale(1)' : undefined,
  }}>
    <img src={src} alt="" decoding="async" fetchPriority={eager ? 'high' : undefined} loading={eager ? 'eager' : 'lazy'} style={crop ? { transform: crop } : undefined} />
  </div>
}

function EquipmentCard({ item }: { item: Equipment }) {
  return <article className="about-equipment-card">
    <img className="about-equipment-scene" src={item.scene} alt="" width={1920} height={874}
      draggable={false} loading="lazy" decoding="async" />
    <div className="about-equipment-copy">
      <div>
        <ul className="about-equipment-tags">{equipmentTags.map(tag => <li key={tag}>{tag}</li>)}</ul>
        <h3>{item.title}</h3>
      </div>
      <p>{equipmentDescription}</p>
    </div>
  </article>
}

function Education() {
  return <div className="about-education about-frame">
    <div className="about-education-copy">
      <AboutArtwork artwork={educationArtwork} />
      <EducationText />
      <InteriorLink href="#booking">Консультация</InteriorLink>
    </div>
    <Diplomas />
  </div>
}

const productPrices = [[307, 485], [494, 712], [1257, 387], [1399, 638]] as const
const productArrows = [210.57, 668.57, 1120.57, 1561.57]

function HomeCare() {
  const dialog = useRef<HTMLDialogElement>(null)
  const openShop = () => dialog.current?.showModal()

  return <div className="about-care about-frame">
    <div className="about-care-ribbons" aria-hidden="true" />
    {careArtwork.map(({ src, frame: [left, top, width, height] }) => (
      <img key={src} className="about-care-product" src={src} alt="" width={width} height={height}
        loading="lazy" decoding="async" style={{ left: `${left}em`, top: `${top}em`, width: `${width}em` }} />
    ))}
    <div className="about-care-fade" aria-hidden="true" />
    <div className="about-care-heading">
      <CareHeading dialog={dialog} />
    </div>
    {productPrices.map(([left, top]) => <div key={left} className="about-care-price" style={{ left: `${left}em`, top: `${top}em` }}>
      <span>50.000 Р.</span>
    </div>)}
    {productArrows.map((left, index) => <div key={left} className="about-care-arrow glass-arrows-scaled" style={{ left: `${left}em` }}>
      <GlassArrowButton plain direction="right" ariaLabel={`Подробнее о товаре ${index + 1}`} onClick={openShop} />
    </div>)}
  </div>
}

export function AboutDesktop({ promotions }: { promotions: ReactNode }) {
  return <div className="about-desktop">
    <CatalogueIntro title="О центре" subtitle="Клиника" />
    <div className="about-desktop-team about-frame" role="img" aria-label="Команда клиники «Богиня»">
      <AboutArtwork artwork={teamArtwork} eager />
      <div className="about-team-fade" aria-hidden="true"><BlurLayers /></div>
    </div>
    <section className="about-desktop-section" aria-labelledby="about-equipment-heading">
      <h2 id="about-equipment-heading" className="sr-only">Оборудование клиники</h2>
      <SectionMarquee centered title="Технологии" subtitle="Препараты" />
      <AboutCarousel stacked items={equipment} label="Оборудование клиники" className="about-equipment about-frame"
        renderSlide={item => <EquipmentCard item={item} />} />
    </section>
    <section className="about-desktop-section">
      <SectionMarquee centered title="Безопасность" subtitle="Врачи" firstTitle="Запись" lastSubtitle="Форма" />
      <Education />
    </section>
    <section className="about-desktop-section" aria-label="Домашний уход">
      <SectionMarquee centered title="Уход" subtitle="Домашний" />
      <HomeCare />
    </section>
    <div className="about-desktop-section about-promotions">
      <SectionMarquee centered title="Акции" subtitle="Скидки" />
      {promotions}
    </div>
  </div>
}
