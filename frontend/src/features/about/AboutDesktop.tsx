import { AboutArtwork, Education } from './education'
import { BlurLayers } from '../../shared/ui/BlurLayers'
import type { ReactNode } from 'react'
import { CatalogueIntro } from '../../shared/ui/PageHeading'
import { SectionMarquee } from '../../shared/ui/SectionMarquee'
import { teamArtwork } from './desktopData'
import { CareShowcase } from './CareShowcase'
import { EquipmentCarousel } from './EquipmentCard'
import './AboutDesktop.css'

export function AboutDesktop({ promotions }: { promotions: ReactNode }) {
  return <div className="about-desktop">
    <CatalogueIntro title="О центре" subtitle="Клиника" />
    <div className="about-desktop-team about-frame" role="img" aria-label="Команда клиники «Богиня»">
      <AboutArtwork artwork={teamArtwork} eager />
      <div className="about-team-fade" aria-hidden="true"><BlurLayers smooth /></div>
    </div>
    <section className="about-desktop-section" aria-labelledby="about-equipment-heading">
      <h2 id="about-equipment-heading" className="sr-only">Оборудование клиники</h2>
      <SectionMarquee centered title="Технологии" subtitle="Препараты" />
      <EquipmentCarousel />
    </section>
    <Education />
    <section className="about-desktop-section" aria-label="Домашний уход">
      <SectionMarquee centered title="Уход" subtitle="Домашний" />
      <CareShowcase desktop />
    </section>
    <div className="about-desktop-section about-promotions">
      <SectionMarquee centered title="Акции" subtitle="Скидки" />
      {promotions}
    </div>
  </div>
}
