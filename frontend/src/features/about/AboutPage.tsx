import type { ReactNode } from 'react'
import { useDesktop } from '../../shared/hooks/useDesktop'
import { BlurLayers } from '../../shared/ui/BlurLayers'
import { InteriorLink } from '../../shared/ui/InteriorLink'
import { CatalogueIntro } from '../../shared/ui/PageHeading'
import { SectionMarquee } from '../../shared/ui/SectionMarquee'
import { AboutCarousel, CareHeading, Diplomas, EducationText } from './AboutContent'
import { AboutDesktop } from './AboutDesktop'
import { careArtwork, educationArtwork, equipment, equipmentDescription, equipmentTags } from './desktopData'
import team1 from './assets/team-1.webp'
import team2 from './assets/team-2.webp'
import team3 from './assets/team-3.webp'
import team4 from './assets/team-4.webp'
import team5 from './assets/team-5.webp'
import team6 from './assets/team-6.webp'
import './AboutPage.css'

function Team() {
  return <div className="about-mobile-team" role="img" aria-label="Команда клиники «Богиня»">
    <img src={team3} alt="" />
    <img src={team6} alt="" />
    <img src={team5} alt="" fetchPriority="high" />
    <div className="about-fade about-team-middle"><BlurLayers /></div>
    <img src={team1} alt="" />
    <img src={team2} alt="" />
    <img src={team4} alt="" fetchPriority="high" />
    <div className="about-fade"><BlurLayers /></div>
  </div>
}

function Equipment() {
  return <section className="about-mobile-section" aria-label="Оборудование клиники">
    <SectionMarquee centered title="Безопасность" subtitle="Аппараты" />
    <AboutCarousel items={equipment} stacked className="about-mobile-equipment" label="Оборудование клиники"
      renderSlide={item => <article>
        <div className="about-machine">
          <img src={item.mobileScene ?? item.scene} className={item.mobileScene ? 'about-laser' : undefined}
            alt="" loading="lazy" decoding="async" draggable={false} />
          <div className="about-fade"><BlurLayers /></div>
        </div>
        <h2>{item.title}</h2>
        <ul>{equipmentTags.map(tag => <li key={tag}>{tag}</li>)}</ul>
        <p>{equipmentDescription}</p>
      </article>} />
  </section>
}

function Education() {
  return <section className="about-mobile-section about-mobile-education">
    <SectionMarquee centered title="Безопасность" subtitle="Врачи" />
    <div className="about-mobile-qualification">
      <EducationText />
      <div className="about-mobile-portrait">
        <img src={educationArtwork.src} width={1050} height={1400} alt="" loading="lazy" decoding="async" />
        <div className="about-fade"><BlurLayers /></div>
      </div>
      <InteriorLink href="#booking" className="interior-button-fixed">Консультация</InteriorLink>
    </div>
    <Diplomas />
  </section>
}

const productPairs = [careArtwork.slice(2), careArtwork.slice(0, 2)]

function HomeCare() {
  return <section className="about-mobile-section" aria-label="Домашний уход">
    <SectionMarquee centered title="Безопасность" subtitle="Аппараты" />
    <div className="about-mobile-care">
      <CareHeading />
      <AboutCarousel items={productPairs} className="about-products" label="Средства для домашнего ухода"
        renderSlide={pair => <>
          {pair.map(({ src, frame: [, , width, height] }) => (
            <img src={src} key={src} width={width} height={height} alt="" loading="lazy" decoding="async" draggable={false} />
          ))}
          <div className="about-fade"><BlurLayers /></div>
          <span className="about-price">50.000 Р.</span>
          <span className="about-price">50.000 Р.</span>
        </>} />
    </div>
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
