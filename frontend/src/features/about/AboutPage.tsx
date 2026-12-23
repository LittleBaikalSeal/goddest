import { Education } from './education'
import type { ReactNode } from 'react'
import { useDesktop } from '../../shared/hooks/useDesktop'
import { BlurLayers } from '../../shared/ui/BlurLayers'
import { CatalogueIntro } from '../../shared/ui/PageHeading'
import { SectionMarquee } from '../../shared/ui/SectionMarquee'
import { CareShowcase } from './CareShowcase'
import { AboutDesktop } from './AboutDesktop'
import { EquipmentCarousel } from './EquipmentCard'
import mobileTeam from './assets/team-mobile.webp'
import './AboutPage.css'

function Team() {
  return <div className="about-mobile-team" role="img" aria-label="Команда клиники «Богиня»">
    <img src={mobileTeam} alt="" width="1115" height="1410" fetchPriority="high" />
    <div className="about-fade"><BlurLayers smooth /></div>
  </div>
}

function Equipment() {
  return <section className="about-mobile-section" aria-label="Оборудование клиники">
    <SectionMarquee centered title="Безопасность" subtitle="Аппараты" />
    <EquipmentCarousel />
  </section>
}

function HomeCare() {
  return <section className="about-mobile-section" aria-label="Домашний уход">
    <SectionMarquee centered title="Космецевтика" subtitle="Уход" />
    <CareShowcase />
  </section>
}

export function AboutPage({ promotions }: { promotions: ReactNode }) {
  const desktop = useDesktop()
  if (desktop) return <AboutDesktop promotions={promotions} />

  return <>
    <div className="about-mobile-intro">
      <CatalogueIntro spacious title="О центре" subtitle="Клиника" description="Современные решения для вашей красоты" />
      <Team />
    </div>
    <Equipment />
    <Education />
    <HomeCare />
    {promotions}
  </>
}
