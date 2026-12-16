import { useDesktop } from '../../shared/hooks/useDesktop'
import { CatalogueIntro, PageHeading } from '../../shared/ui/PageHeading'
import { InfoRow } from '../../shared/ui/InfoRows'
import arrow from './assets/SquareArrowOutUpRight.svg'
import { documents } from './documents'
import './LegalPage.css'

export function LegalPage() {
  const desktop = useDesktop()
  return (
    <>
      {desktop ? <CatalogueIntro title="Документация" description="Открытость и прозрачность нашей деятельности" /> : <PageHeading title="Правовая" subtitle="информация" />}
      <section className="legal-documents info-rows info-rows--prominent catalogue-content" aria-label="Правовые документы">
        {documents.map(({ title, icon, summary }) => <InfoRow key={title} title={title} icon={icon} indicator={arrow}
          summary={summary ?? 'Документ пока недоступен'} />)}
      </section>
    </>
  )
}
