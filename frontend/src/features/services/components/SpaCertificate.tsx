import { SectionMarquee } from '../../../shared/ui/SectionMarquee'
import { ArrowLink } from '../../../shared/ui/ArrowLink'
import { InfoRow } from '../../../shared/ui/InfoRows'
import alert from '../../../shared/assets/alert.svg'
import chevron from '../../../shared/assets/chevron-up.svg'
import card from '../assets/certificate.webp'
import type { Service } from '../catalogue'
import './SpaCertificate.css'

const destination = import.meta.env.VITE_SPA_CERTIFICATE_URL
const href = URL.canParse(destination) && new URL(destination).protocol === 'https:' ? destination : undefined

export function SpaCertificate({ detail }: { detail: Service['details'][number] }) {
  const [intro,...conditions] = detail.paragraphs
  return <section className="spa-certificate uppercase" aria-label={detail.title}>
    <SectionMarquee centered title="Бонусы" subtitle="Подарки" />
    <div className="info-rows">
      <div className="certificate-panel">
        <div className="certificate-art"><img src={card} loading="lazy" alt="" /></div>
        <div className="certificate-copy">
          <h2>{detail.title}</h2>
          <p>{intro}</p>
          {href && <ArrowLink href={href}>Купить сертификат</ArrowLink>}
        </div>
      </div>
      {!!conditions.length && <InfoRow title="Условия" icon={alert} indicator={chevron} summary={conditions[0]}>
        {conditions.map((line,i) => <p key={i}>{line}</p>)}
      </InfoRow>}
    </div>
  </section>
}
