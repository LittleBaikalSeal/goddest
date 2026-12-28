import type { ReactNode } from 'react'
import { useSpecialists } from '../useSpecialists'
import { SectionMarquee } from '../../../shared/ui/SectionMarquee'
import { SpecialistCarousel } from './SpecialistCarousel'

import wordmark from '../assets/wordmark.svg'

export function Specialists({ ids, reviews, treatment }: { ids?: string[]; reviews?: (id: string) => ReactNode; treatment?: boolean }) {
  const profiles = useSpecialists().filter(p=>!ids || ids.includes(p.id))
  if (!profiles.length) return null
  return (
    <section id="specialists" data-treatment={treatment || undefined} aria-labelledby="specialists-heading" className="specialists relative isolate overflow-hidden">
      <h2 id="specialists-heading" className="sr-only">Специалисты</h2>
      <SectionMarquee centered title="Специалисты" subtitle="Карточки" />
      <img src={wordmark} alt="" width="1920" height="586" aria-hidden="true" className="specialists-wordmark pointer-events-none" />
      <SpecialistCarousel home profiles={profiles} reviews={reviews} />
    </section>
  )
}
