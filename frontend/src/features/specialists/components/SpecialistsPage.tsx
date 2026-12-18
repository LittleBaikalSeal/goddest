import { useDesktop } from '../../../shared/hooks/useDesktop'
import { useRef } from 'react'
import { CatalogueIntro, PageHeading } from '../../../shared/ui/PageHeading'
import { useSpecialists } from '../useSpecialists'
import type { SpecialistProfile } from '../profiles'
import { SpecialistCarousel } from './SpecialistCarousel'
import { SpecialistStage } from './SpecialistStage'

function ProfileCard({ profile, index }: { profile: SpecialistProfile; index: number }) {
  const stage = useRef<HTMLDivElement>(null)
  return <li><SpecialistStage profile={profile} stage={stage} side={index % 2 ? 'right' : 'left'} /></li>
}

export function SpecialistsPage() {
  const desktop = useDesktop()
  const specialistProfiles = useSpecialists()
  if (desktop) return <>
    <CatalogueIntro spacious title="Специалисты" subtitle="Карточки" />
    <section className="specialist-showcase relative isolate overflow-hidden" aria-label="Специалисты клиники">
      <SpecialistCarousel profiles={specialistProfiles} />
    </section>
  </>
  return <>
    <PageHeading title="Специалисты" subtitle="Карточки" />
    <ul className="specialist-catalogue" aria-label="Специалисты клиники">
      {specialistProfiles.map((profile, index) => <ProfileCard key={profile.id} profile={profile} index={index} />)}
    </ul>
  </>
}
