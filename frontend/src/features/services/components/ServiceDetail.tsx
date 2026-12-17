import { useState } from 'react'
import { DetailHero } from '../../../shared/ui/DetailHero'
import { InfoRow } from '../../../shared/ui/InfoRows'
import { GlassIconButton } from '../../../shared/ui/glass/GlassIconButton'
import check from '../../../shared/assets/available.svg'
import play from '../../../shared/assets/play-large.svg'
import chevron from '../../../shared/assets/chevron-up.svg'
import { getService } from '../detailData'
import { acneDetail } from '../acneDetail'
import { InteriorLink } from '../../../shared/ui/InteriorLink'
import './ServiceDetail.css'

export function ServiceDetail({ slug, service }: { slug: string; service: NonNullable<ReturnType<typeof getService>> }) {
  const acne = slug === 'acne'
  const [expanded, setExpanded] = useState(acne)

  return <section className="service-detail interior-content info-rows info-rows--prominent" aria-label={service.title}>
    <DetailHero title={service.title} className="service-detail-hero" media={<>
      <img src={service.image} alt="" />
      <GlassIconButton disabled ariaLabel="Видео процедуры пока недоступно"><img src={play} alt="" /></GlassIconButton>
    </>} actions={<>
      {service.price && <p>{service.price}</p>}
      <div>
        {slug !== 'injections' && slug !== 'aesthetics' && <InteriorLink href="#service-info" onClick={() => setExpanded(true)}>Подробнее</InteriorLink>}
        <InteriorLink dark href="#booking">Записаться</InteriorLink>
      </div>
    </>} />
    {(slug !== 'injections' && slug !== 'aesthetics') && <div id="service-info">
      <InfoRow title="Вся информация об услуге" icon={check} indicator={chevron} open={expanded} onOpenChange={setExpanded}
        summary={acne ? 'Акне — хроническое воспалительное заболевание кожи' : undefined}>
        {acne ? <div className="info-rows">
          {acneDetail.map(({ title, paragraphs }, index) => <InfoRow key={title} title={title} indicator={chevron} open={index === 0} summary={index > 0 ? paragraphs[0] : undefined}>
            {paragraphs.map(text => <p key={text}>{text}</p>)}
          </InfoRow>)}
        </div> : <p>Подробности об услуге можно уточнить в клинике.</p>}
      </InfoRow>
    </div>}
  </section>
}

const commonQuestions = [
  ['Как записаться на приём?', 'Оставьте номер телефона в форме записи, и клиника свяжется с вами.'],
  ['Как подготовиться к процедуре?', 'Уточните рекомендации у специалиста при записи.'],
  ['Где узнать стоимость?', 'На странице цен есть поиск по услугам. Стоимость также можно уточнить в клинике.'],
  ['Как связаться с филиалом?', 'Телефоны и адреса филиалов доступны в разделе «Контакты».'],
]

export function ServiceQuestions() {
  return <section className="service-questions interior-content" aria-labelledby="service-questions-heading">
    <h2 id="service-questions-heading">У нас часто спрашивают</h2>
    <div className="info-rows">
      {commonQuestions.map(([title, answer]) => <InfoRow key={title} title={title} summary={answer} icon={check} indicator={chevron}>
        <p>{answer}</p>
      </InfoRow>)}
    </div>
  </section>
}
