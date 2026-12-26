import type { Service } from '../catalogue'
import { InfoRow } from '../../../shared/ui/InfoRows'
import check from '../../../shared/assets/available.svg'
import chevron from '../../../shared/assets/chevron-up.svg'
import './ServiceDetail.css'

export function ServiceQuestions({ questions }: { questions: Service['details'] }) {
  if (!questions.length) return null
  return <section className="service-questions interior-content" aria-labelledby="service-questions-heading">
    <h2 id="service-questions-heading">У нас часто спрашивают</h2>
    <div className="info-rows">
      {questions.map(({title, paragraphs}, index) => <InfoRow key={index} title={title} summary={paragraphs[0]} icon={check} indicator={chevron}>
        {paragraphs.map((answer,i) => <p key={i}>{answer}</p>)}
      </InfoRow>)}
    </div>
  </section>
}
