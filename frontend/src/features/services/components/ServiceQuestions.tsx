import { bookingSectionEnabled } from '../../booking'
import { InfoRow } from '../../../shared/ui/InfoRows'
import check from '../../../shared/assets/available.svg'
import chevron from '../../../shared/assets/chevron-up.svg'
import './ServiceDetail.css'

const commonQuestions = [
  ['Как записаться на приём?', bookingSectionEnabled
    ? 'Оставьте номер телефона в форме записи, и клиника свяжется с вами.'
    : 'Нажмите «Записаться», чтобы перейти к онлайн-записи.'],
  ['Как подготовиться к процедуре?', 'Уточните рекомендации у специалиста при записи.'],
  ['Где узнать стоимость?', 'На странице цен есть поиск по услугам. Стоимость также можно уточнить в клинике.'],
  ['Как связаться с филиалом?', 'Телефоны и адреса филиалов доступны в разделе «Контакты».'],
]

export function ServiceQuestions({ slug }: { slug: string }) {
  if (!['skin-lesion-removal', 'hair-removal'].includes(slug)) return null
  return <section className="service-questions interior-content" aria-labelledby="service-questions-heading">
    <h2 id="service-questions-heading">У нас часто спрашивают</h2>
    <div className="info-rows">
      {commonQuestions.map(([title, answer]) => <InfoRow key={title} title={title} summary={answer} icon={check} indicator={chevron}>
        <p>{answer}</p>
      </InfoRow>)}
    </div>
  </section>
}
