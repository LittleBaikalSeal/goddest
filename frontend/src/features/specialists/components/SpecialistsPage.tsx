import { useRef, type ReactNode } from 'react'
import { useDesktop } from '../../../shared/hooks/useDesktop'
import { CatalogueIntro } from '../../../shared/ui/PageHeading'
import type { SpecialistProfile } from '../profiles'
import { useSpecialists } from '../useSpecialists'
import { SpecialistCarousel } from './SpecialistCarousel'
import { SpecialistStage } from './SpecialistStage'

function CatalogueCard({ profile, first, reviews }: { reviews: ReactNode; profile: SpecialistProfile; first: boolean }) {
  const stage = useRef<HTMLDivElement>(null)
  if (first) return <section className="specialist-showcase relative isolate" aria-label="Специалисты клиники">
    <SpecialistStage profile={profile} reviews={reviews} stage={stage} showcase />
  </section>
  return <SpecialistStage profile={profile} reviews={reviews} stage={stage} side="auto" />
}

export function SpecialistsPage({ reviews }: { reviews: (id: string) => ReactNode }) {
  const desktop = useDesktop()
  const profiles = useSpecialists()
  return <>
    <CatalogueIntro spacious title="Специалисты" subtitle="Карточки"
      description="Профессионалы, которым доверяют свою красоту" />
    {desktop
      ? profiles.map((profile, index) => <CatalogueCard key={profile.id} profile={profile} reviews={reviews(profile.id)} first={index === 0} />)
      : <section className="specialist-showcase relative isolate" aria-label="Специалисты клиники">
          <SpecialistCarousel profiles={profiles} reviews={reviews} />
        </section>}
  </>
}
