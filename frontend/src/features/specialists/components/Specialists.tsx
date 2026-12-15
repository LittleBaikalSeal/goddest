import { SectionMarquee } from '../../../shared/ui/SectionMarquee'
import { SpecialistCarousel } from './SpecialistCarousel'

import wordmark from '../assets/wordmark.svg'

export function Specialists() {
  return (
    <section id="specialists" aria-labelledby="specialists-heading" className="specialists relative isolate overflow-hidden">
      <h2 id="specialists-heading" className="sr-only">Специалисты</h2>
      <SectionMarquee centered title="Специалисты" subtitle="Карточки" />
      <img src={wordmark} alt="" width="1920" height="586" aria-hidden="true" className="specialists-wordmark pointer-events-none" />
      <SpecialistCarousel home />
    </section>
  )
}
