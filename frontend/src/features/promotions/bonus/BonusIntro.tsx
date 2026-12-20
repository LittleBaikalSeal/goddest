import { useLayoutEffect, useRef } from 'react'
import { ArrowLink } from '../../../shared/ui/ArrowLink'
import { GlassArrows } from '../../../shared/ui/glass/GlassArrowButton'
import { CatalogueIntro } from '../../../shared/ui/PageHeading'
import { SectionMarquee } from '../../../shared/ui/SectionMarquee'
import { InfoRow } from '../../../shared/ui/InfoRows'
import question from '../../../shared/assets/question.svg'
import alert from '../../../shared/assets/alert.svg'
import chevron from '../../../shared/assets/chevron-up.svg'
import type { Program } from '../../loyalty'
import { Gradient } from './Gradient'
import { metals } from './cards'
import { mountCarousel } from './carousel'
import './BonusIntro.css'

function CardCarousel({ cards }: Pick<Program, 'cards'>) {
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
    <div className="bonus-arrows">
      <GlassArrows previousLabel="Предыдущая карта" nextLabel="Следующая карта"
        onMove={step => carousel.current?.move(step)} />
    </div>
  </div>
}

export function BonusIntro({ program }: { program: Program }) {
  const { referral } = program
  return <>
    <div className="bonus-intro">
      <CatalogueIntro title={program.title} subtitle="Информация"
        description={program.description} />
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
      <SectionMarquee centered title="Бонусы" subtitle="Подарки" />
      <div className="catalogue-content info-rows info-rows--prominent info-rows--detail">
        <article className="bonus-referral">
          {program.image && <img src={program.image} alt="" loading="lazy" />}
          <span>{referral.period}</span>
          <div>
            <span>{referral.label}</span>
            <h2>{referral.title}</h2>
            <p>{referral.text}</p>
          </div>
        </article>
        {program.details.map(({ title, text }, index) =>
          <InfoRow key={index} title={title} icon={index === 0 ? question : alert} indicator={chevron} summary={text}><p>{text}</p></InfoRow>)}
      </div>
    </section>
  </>
}
