import { useRef, type ReactNode } from 'react'
import { useDesktop } from '../../../shared/hooks/useDesktop'
import { CatalogueIntro } from '../../../shared/ui/PageHeading'
import { Education } from '../../about/showcase'
import type { SpecialistProfile } from '../profiles'
import { SpecialistStage } from './SpecialistStage'

export function SpecialistDetail({ profile, reviews }: { profile: SpecialistProfile; reviews: ReactNode }) {
  const desktop = useDesktop()
  const stage = useRef<HTMLDivElement>(null)
  return <>
    <CatalogueIntro spacious title="Специалист" subtitle="Карточка"
      description="Профессионалы, которым доверяют свою красоту" />
    <section className="specialist-showcase relative isolate" aria-label={profile.surname + ' ' + profile.given}>
      <SpecialistStage mobile={!desktop} profile={profile} stage={stage} showcase detail reviews={reviews} />
    </section>
    {profile.diplomas && <Education diplomas={profile.diplomas} />}
  </>
}
