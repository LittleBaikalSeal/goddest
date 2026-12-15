import { SectionMarquee } from '../../../shared/ui/SectionMarquee'
import { SpecialistCarousel } from './SpecialistCarousel'

import wordmark from '../assets/wordmark.svg'

export function Specialists() {
  return (
    <section id="specialists" aria-labelledby="specialists-heading" className="specialists relative isolate overflow-hidden pb-16 md:pb-32">
      <h2 id="specialists-heading" className="sr-only">Специалисты</h2>
      <SectionMarquee title="Специалисты" subtitle="Карточки" />
      <img src={wordmark} alt="" width="1920" height="586" aria-hidden="true" className="specialists-wordmark pointer-events-none" />
      <SpecialistCarousel home />
    </section>
  )
}
