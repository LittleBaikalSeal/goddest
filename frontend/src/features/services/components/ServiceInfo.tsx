import { InfoRow } from '../../../shared/ui/InfoRows'
import info from '../../../shared/assets/info.svg'
import question from '../../../shared/assets/question.svg'
import alert from '../../../shared/assets/alert.svg'
import chevron from '../../../shared/assets/chevron-up.svg'
import type { Service } from '../catalogue'
import { useDesktop } from '../../../shared/hooks/useDesktop'

export function ServiceInfo({ details, description, slug }: Pick<Service, 'details' | 'description' | 'slug'>) {
  const desktop = useDesktop()
  if (!description && !details.length) return null
  const showDescription = description && !details[0]?.paragraphs[0]?.startsWith(description)
  const rows = details.map(({ title, paragraphs }, index) => (
    <InfoRow
      key={index}
      title={title}
      icon={!desktop ? info : slug === 'acne' ? undefined : [info, question, alert][index]}
      indicator={chevron}
      open={desktop && index === 0}
      summary={paragraphs[0]}
    >
      {paragraphs.map((text, i) => <p key={i}>{text}</p>)}
    </InfoRow>
  ))

  return (
    <section id="service-info" className="info-rows info-rows--detail detail-inset uppercase" aria-label="Об услуге">
      {showDescription && <p>{description}</p>}
      {rows}
    </section>
  )
}
