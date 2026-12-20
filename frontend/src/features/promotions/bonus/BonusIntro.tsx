import { useLayoutEffect, useRef } from 'react'
import { useDesktop } from '../../../shared/hooks/useDesktop'
import { ArrowLink } from '../../../shared/ui/ArrowLink'
import { GlassArrows } from '../../../shared/ui/glass/GlassArrowButton'
import { CatalogueIntro } from '../../../shared/ui/PageHeading'
import { SectionMarquee } from '../../../shared/ui/SectionMarquee'
import { InfoRow } from '../../../shared/ui/InfoRows'
import question from '../../../shared/assets/question.svg'
import info from '../../../shared/assets/info.svg'
import alert from '../../../shared/assets/alert.svg'
import chevron from '../../../shared/assets/chevron-up.svg'
import type { Program } from '../../loyalty'
import { Gradient } from './Gradient'
import { metals } from './cards'
import { mountCarousel } from './carousel'
import mobileReferral from './assets/referral-mobile.webp'
import './BonusIntro.css'

function CardCarousel({ cards }: Pick<Program, 'cards'>) {
  const desktop = useDesktop()
  const scene = useRef<HTMLDivElement>(null)
  const carousel = useRef<ReturnType<typeof mountCarousel> | null>(null)
  useLayoutEffect(() => {
    if (!scene.current) return
    const instance = mountCarousel(scene.current, cards)
    carousel.current = instance
    return () => {
      instance.dispose()
      carousel.current = null
    }
  }, [cards])

  return <div ref={scene} className="bonus-scene" role="group" aria-label="Виртуальные бонусные карты">
    {cards.map((card, index) => <button key={index} type="button" className="bonus-card media-feedback">
      <span className="bonus-flip">
        <span className="bonus-metal" style={{ backgroundColor: metals[index] }}>
          <Gradient className="bonus-gradient" metal={metals[index]} speed={1.75} phase={index * 2.1} />
        </span>
        <span className="bonus-face">
          <span className="bonus-name">{card.name}</span>
        </span>
        <span className="bonus-face bonus-back">
          <span className="bonus-terms">{card.condition}<br />Кэшбэк {card.cashback}</span>
        </span>
      </span>
    </button>)}
    {desktop && <div className="bonus-arrows">
      <GlassArrows previousLabel="Предыдущая карта" nextLabel="Следующая карта"
        onMove={step => carousel.current?.move(step)} />
    </div>}
  </div>
}

export function BonusIntro({ program }: { program: Program }) {
  const desktop = useDesktop()
  const { referral } = program
  const detailsIcon = desktop ? alert : info
  return <>
    <div className="bonus-intro">
      <CatalogueIntro spacious={!desktop} title={program.title} subtitle="Информация"
        description={desktop ? program.description : 'Современные решения для вашей красоты'} />
      <div className="bonus-badge">
        <div className="bonus-badge-heading">
          <h2>Виртуальные бонусные<br />карты сети «Богиня»</h2>
          <div>
            <p>{referral.title}</p>
            <ArrowLink href="#booking">Записаться</ArrowLink>
          </div>
        </div>
        <CardCarousel cards={program.cards} />
      </div>
    </div>
    <section className="bonus-gifts" aria-label="Бонусы и подарки">
      {desktop && <SectionMarquee centered title="Бонусы" subtitle="Подарки" />}
      <div className="catalogue-content info-rows info-rows--prominent info-rows--detail">
        <article className="bonus-referral">
          {desktop && program.image && <img src={program.image} alt="" loading="lazy" />}
          <span>{referral.period}</span>
          <div>
            <span>{referral.label}</span>
            <h2>{referral.title}</h2>
            {!desktop && <img src={mobileReferral} alt="" width="684" height="872" />}
            <p className={desktop ? undefined : 'type-caption-regular'}>{referral.text}</p>
          </div>
        </article>
        {program.details.map(({ title, text }, index) =>
          <InfoRow key={index} title={title} icon={index === 0 ? question : detailsIcon} indicator={chevron} summary={text}><p>{text}</p></InfoRow>)}
      </div>
    </section>
  </>
}
