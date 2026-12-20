import { useDesktop } from '../../../shared/hooks/useDesktop'
import { CatalogueIntro } from '../../../shared/ui/PageHeading'
import { useSpecialists } from '../useSpecialists'
import { SpecialistCarousel } from './SpecialistCarousel'

export function SpecialistsPage() {
  const desktop = useDesktop()
  const profiles = useSpecialists()
  return <>
    <CatalogueIntro spacious title="Специалисты" subtitle="Карточки"
      description={desktop ? undefined : 'Профессионалы, которым доверяют свою красоту'} />
    <section className="specialist-showcase relative isolate" aria-label="Специалисты клиники">
      <SpecialistCarousel profiles={profiles} />
    </section>
  </>
}
