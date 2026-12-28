import { useLayoutEffect, useRef, useState } from 'react'
import { useDesktop } from '../../../shared/hooks/useDesktop'
import { GlassArrows } from '../../../shared/ui/glass/GlassArrowButton'
import { CatalogueIntro } from '../../../shared/ui/PageHeading'
import { SectionMarquee } from '../../../shared/ui/SectionMarquee'
import { InfoRow } from '../../../shared/ui/InfoRows'
import question from '../../../shared/assets/question.svg'
import info from '../../../shared/assets/info.svg'
import alert from '../../../shared/assets/alert.svg'
import chevron from '../../../shared/assets/chevron-up.svg'
import type { Program } from '../../loyalty'
import { PortraitFade } from '../../loyalty/site'
import { Gradient } from './Gradient'
import { backMetals, metals } from './cards'
import { mountCarousel } from './carousel'
import desktopReferral from './assets/referral.webp'
import mobileReferral from './assets/referral-mobile.webp'
import './BonusIntro.css'

// Only the original imported photo has separate art-directed replacements.
const originalReferral = '/2bcedca4-635d-4b12-84db-b9ef30bb22ea/image/1.webp'

function CardCarousel({ cards }: Pick<Program, 'cards'>) {
  const desktop = useDesktop()
  const [visibleBack, setVisibleBack] = useState<number | null>(null)
  const scene = useRef<HTMLDivElement>(null)
  const carousel = useRef<ReturnType<typeof mountCarousel> | null>(null)
  useLayoutEffect(() => {
    if (!scene.current) return
    const instance = mountCarousel(scene.current, cards, setVisibleBack)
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
          <span className="bonus-wood" />
          <span className="bonus-wordmark" />
        </span>
        <span className="bonus-face bonus-front">
          <span className="bonus-name">{card.name}</span>
        </span>
        <span className="bonus-face bonus-back" style={{ backgroundColor: backMetals[index] }}>
          {visibleBack === index && <Gradient className="bonus-gradient" metal={backMetals[index]} speed={1.75} phase={31.9} />}
          <span className="bonus-wood" />
          <span className="bonus-wordmark" />
          <span className="bonus-terms">
            <span className="bonus-cashback">Кэшбэк {card.cashback}</span>
            <span className="bonus-condition">{card.condition}</span>
          </span>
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
  const referralImage = program.image?.endsWith(originalReferral)
    ? (desktop ? desktopReferral : mobileReferral)
    : program.image
  const detailsIcon = desktop ? alert : info
  return <>
    <div className="bonus-intro">
      <CatalogueIntro spacious={!desktop} title={program.title} subtitle="Информация"
        description={program.description} />
      <div className="bonus-badge">
        <CardCarousel cards={program.cards} />
      </div>
    </div>
    <section className="bonus-gifts" aria-label="Бонусы и подарки">
      {desktop && <SectionMarquee centered title="Бонусы" subtitle="Подарки" />}
      <div className="catalogue-content info-rows info-rows--prominent info-rows--detail">
        <article className="bonus-referral">
          {desktop && referralImage && <img src={referralImage} alt="" loading="lazy" />}
          <span>{referral.period}</span>
          <div className="bonus-referral-copy">
            <span>{referral.label}</span>
            <h2>{referral.title.replace(/ +(?=\d+ баллов)/iu, '  ')}</h2>
            {!desktop && referralImage && <img src={referralImage} alt="" loading="lazy" width="684" height="872" />}
            <p className={desktop ? undefined : 'type-caption-regular'}>{referral.text}</p>
          </div>
          {!desktop && referralImage && <PortraitFade />}
        </article>
        {program.details.map(({ title, text }, index) =>
          <InfoRow key={index} title={title} icon={index === 0 ? question : detailsIcon} indicator={chevron} summary={text}><p>{text}</p></InfoRow>)}
      </div>
    </section>
  </>
}
