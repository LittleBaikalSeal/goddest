import { useLayoutEffect, useRef } from 'react'
import { GlassArrows } from '../../../shared/ui/glass/GlassArrowButton'
import { CatalogueIntro } from '../../../shared/ui/PageHeading'
import { SectionMarquee } from '../../../shared/ui/SectionMarquee'
import { InfoRow } from '../../../shared/ui/InfoRows'
import question from '../../../shared/assets/question.svg'
import alert from '../../../shared/assets/alert.svg'
import chevron from '../../../shared/assets/chevron-up.svg'
import friends from './assets/friends.webp'
import { Gradient } from './Gradient'
import { bonusCards } from './cards'
import { mountCarousel } from './carousel'
import './BonusIntro.css'

function CardCarousel() {
  const scene = useRef<HTMLDivElement>(null)
  const carousel = useRef<ReturnType<typeof mountCarousel> | null>(null)
  useLayoutEffect(() => {
    if (!scene.current) return
    const instance = mountCarousel(scene.current)
    carousel.current = instance
    return () => {
      instance.dispose()
      carousel.current = null
    }
  }, [])

  return <div ref={scene} className="bonus-scene" role="group" aria-label="Виртуальные бонусные карты">
    {bonusCards.map((card, index) => <button key={card.name} type="button" className="bonus-card">
      <span className="bonus-flip">
        <span className="bonus-metal" style={{ backgroundColor: card.metal }}>
          <Gradient className="bonus-gradient" metal={card.metal} speed={2.05} phase={index * 2.1} />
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

const conditions = [
  {
    title: 'Условие о досрочном расторжении и возврате денежных средств по абонементам',
    icon: question,
    text: 'В случае досрочного расторжения абонемента клиент имеет право на возврат оставшихся неиспользованных сеансов. Возврат осуществляется с перерасчетом стоимости каждого сеанса по полной цене, установленной на момент приобретения. Остаток денежных средств, подлежащий возврату, возвращается клиенту в течение 14 (четырнадцати) календарных дней со дня подачи письменного заявления на возврат средств.',
  },
  {
    title: 'Условия', icon: alert,
    text: 'Бесплатно сделать процедуру можно 1 раз в 2 недели | В одно посещение необходимо сделать 2 процедуры, одну из которых вы делаете 100% бесплатно, а вторую оплачиваете по полной стоимости наличными от 2500 руб.',
  },
]

export function BonusIntro() {
  return <>
    <div className="bonus-intro">
      <CatalogueIntro title="Система лояльности" subtitle="Информация"
        description="Накопительные преимущества и забота о каждом вашем визите." />
      <CardCarousel />
    </div>
    <section className="bonus-gifts" aria-label="Бонусы и подарки">
      <SectionMarquee centered title="Бонусы" subtitle="Подарки" />
      <div className="catalogue-content info-rows info-rows--prominent info-rows--detail">
        <article className="bonus-referral">
          <img src={friends} alt="" loading="lazy" />
          <span>С 15.07-31.08 2026</span>
          <div>
            <span>Реферальная система</span>
            <h2>Приведи подругу, получи 2000 баллов</h2>
            <p>Оплата только наличными | *Подруга сможет потратить сразу 1000 баллов на оплату консультации и первой процедуры | *Полученные баллы можно потратить, оплатив до 20% от стоимости процедур и 10% на космецевтику | *Приведите подругу, которая не была в клиниках Богиня и получите 2000 баллов на свой личный счёт, подруга получит 1000 баллов.</p>
          </div>
        </article>
        {conditions.map(({ title, icon, text }) =>
          <InfoRow key={title} title={title} icon={icon} indicator={chevron} summary={text}><p>{text}</p></InfoRow>)}
      </div>
    </section>
  </>
}
