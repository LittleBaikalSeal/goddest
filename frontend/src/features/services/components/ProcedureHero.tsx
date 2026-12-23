import { useRef, type ReactNode } from 'react'
import { useDesktop } from '../../../shared/hooks/useDesktop'
import { DetailHero } from '../../../shared/ui/DetailHero'
import { InteriorLink } from '../../../shared/ui/InteriorLink'
import { GlassIconButton } from '../../../shared/ui/glass/GlassIconButton'
import { drawVideoBackdrop } from '../../../shared/ui/glass/drawPhotoBackdrop'
import play from '../../../shared/assets/play-large.svg'
import { bookingLink } from '../../booking'
import { priceText, rubles, type Service } from '../catalogue'
import { procedureImage } from '../procedureImages'
import { ServiceCatalogueHero } from './ServiceCatalogueHero'
import './ProcedureHero.css'

function ProcedurePhoto({ src, crop }: { src: string; crop?: string }) {
  const photo = useRef<HTMLImageElement>(null)
  return <div className="procedure-photo" data-crop={crop}>
    <img ref={photo} src={src} alt="" fetchPriority="high" />
    <GlassIconButton backgroundRef={photo} drawBackdrop={drawVideoBackdrop}
      ariaLabel="Видео об услуге пока недоступно" disabled>
      <img src={play} alt="" />
    </GlassIconButton>
  </div>
}

function showInfo() {
  const row = document.querySelector<HTMLDetailsElement>('#service-info > details')
  if (row) row.open = true
}

export function ProcedureHero({ service, reviews, onNavigate }: {
  service: Service
  reviews?: ReactNode
  onNavigate?: (step: number) => void
}) {
  const desktop = useDesktop()
  const price = priceText(service)
  const oldPrice = rubles(service.oldAmount)
  const artwork = service.defaultHero && service.heroImage ? procedureImage(service.slug) : undefined
  const photo = artwork ?? service.heroImage
  const crop = artwork ? service.slug : undefined
  const media = photo ? <ProcedurePhoto src={photo} crop={crop} /> : null
  const more = (service.description || service.details.length > 0) &&
    <InteriorLink href="#service-info" onClick={showInfo}>Подробнее</InteriorLink>
  const characteristics = !!service.characteristics?.length && <dl className="procedure-characteristics uppercase">
    {service.characteristics.map(({ name, value }, i) => <div key={i}>
      <dt>{name}</dt>
      <dd>{value}</dd>
    </div>)}
  </dl>

  if (!desktop) {
    return <div className="procedure-mobile">
      <ServiceCatalogueHero
        detail={{
          title: service.title,
          price,
          code: service.medicalCode,
          description: '',
          media,
          reviews,
        }}
        compactTitle={service.title.length > 30}
        onNavigate={onNavigate}
      />
      {characteristics}
      {more}
    </div>
  }

  return <section className="interior-content uppercase" aria-label="Услуга">
    <DetailHero title={service.title} className="procedure-hero" media={media}
      actions={<>
        {price && <p>{price}{oldPrice && <del>{oldPrice}</del>}</p>}
        <div>
          {more}
          <InteriorLink dark href={bookingLink()}>Записаться</InteriorLink>
        </div>
      </>}>
      <div className="procedure-reviews">{reviews}</div>
      {service.medicalCode && <p className="mt-4 opacity-60">{service.medicalCode}</p>}
      {characteristics}
    </DetailHero>
  </section>
}
