import { InfoRow } from '../../../shared/ui/InfoRows'
import check from '../../../shared/assets/available.svg'
import info from '../../../shared/assets/info.svg'
import question from '../../../shared/assets/question.svg'
import alert from '../../../shared/assets/alert.svg'
import chevron from '../../../shared/assets/chevron-up.svg'
import type { Service } from '../catalogue'
import { procedureImage } from '../procedureImages'
import { useDesktop } from '../../../shared/hooks/useDesktop'

export function ServiceInfo({ details, description, slug }: Pick<Service, 'details' | 'description' | 'slug'>) {
  const desktop = useDesktop()
  if (!description && !details.length) return null
  const procedure = !!procedureImage(slug)
  const firstParagraph = details[0]?.paragraphs[0]
  const duplicateIntro = !!description && firstParagraph?.startsWith(description)
  // The acne import stores the short introduction again at the start of its first section.
  const useLead = slug === 'acne' && duplicateIntro && details[0].paragraphs.length > 1
  const intro = useLead ? firstParagraph : duplicateIntro ? undefined : description
  const expanded = desktop && (slug === 'acne' || slug === 'hardware')
  const rows = details.map(({ title, paragraphs }, index) => {
    const body = useLead && index === 0 ? paragraphs.slice(1) : paragraphs
    return (
      <InfoRow
        key={index}
        title={title}
        icon={!desktop ? info : slug === 'acne' ? undefined : [info, question, alert][index]}
        indicator={chevron}
        open={desktop && index === 0 && !useLead}
        summary={body[0]}
      >
        {body.map((text, i) => <p key={i}>{text}</p>)}
      </InfoRow>
    )
  })

  if (procedure) return (
    <section id="service-info" data-service={slug} className="procedure-info info-rows info-rows--detail uppercase" aria-label="Об услуге">
      <InfoRow title="Вся информация об услуге" open={expanded} summary={description || firstParagraph} icon={check} indicator={chevron}>
        {intro && <p>{intro}</p>}
        {details.length > 0 && <div className="info-rows">{rows}</div>}
      </InfoRow>
    </section>
  )

  return (
    <section id="service-info" data-service={slug} className="info-rows info-rows--detail detail-inset uppercase" aria-label="Об услуге">
      {intro && <p>{intro}</p>}
      {rows}
    </section>
  )
}
