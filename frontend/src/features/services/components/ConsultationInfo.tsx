import { InfoRow } from '../../../shared/ui/InfoRows'
import info from '../../../shared/assets/info.svg'
import question from '../../../shared/assets/question.svg'
import alert from '../../../shared/assets/alert.svg'
import chevron from '../../../shared/assets/chevron-up.svg'
import { consultationInfo } from '../detailData'

export function ConsultationInfo({ title }: { title: string }) {
  return <section className="info-rows info-rows--detail detail-inset uppercase" aria-label="Об услуге">
    {consultationInfo.map(([heading, summary], index) =>
      <InfoRow key={heading} title={heading} icon={[info, question, alert][index]} indicator={chevron}
        open={index === 0} summary={index === 0 ? undefined : summary}>
        <p>{index === 0 && title + '. '}{summary}</p>
      </InfoRow>)}
  </section>
}
