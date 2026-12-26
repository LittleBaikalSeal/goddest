import { useRef, type ReactNode } from 'react'
import { useDesktop } from '../../../shared/hooks/useDesktop'
import { CatalogueIntro } from '../../../shared/ui/PageHeading'
import { ArrowLink } from '../../../shared/ui/ArrowLink'
import { BlurLayers } from '../../../shared/ui/BlurLayers'
import { DetailHero } from '../../../shared/ui/DetailHero'
import { InteriorLink } from '../../../shared/ui/InteriorLink'
import { GlassIconButton } from '../../../shared/ui/glass/GlassIconButton'
import { drawVideoBackdrop } from '../../../shared/ui/glass/drawPhotoBackdrop'
import play from '../../../shared/assets/play-large.svg'
import { bookingLink } from '../../booking'
import { priceText, procedureTitle, type Service } from '../catalogue'
import { procedureImage } from '../procedureImages'
import { ServiceHeroSlider } from './ServiceCatalogueHero'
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

// Frames measured in the full 1920 × 775 artboard. Preserve the crop only
// while the editor is using the original transparent photograph.
const frames = new Map<string, [number, number, number, number]>([
  ['acne', [747, 100, 1141, 637]],
  ['injections', [919, -152, 762, 1072]],
  ['aesthetics', [742, -44, 1116, 817]],
  ['hardware', [863, -44, 874, 817]],
  ['skin-lesion-removal', [810, -60, 1106, 817]],
  ['trichology', [810, -60, 1106, 817]],
  ['body-contouring', [810, 0, 1106, 757]],
  ['hair-removal', [771, 0, 1106, 757]],
  ['post-plastic-surgery', [771, 0, 1106, 757]],
  ['spa', [797, 30, 1080, 727]],
])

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
  const artwork = service.defaultHero && service.heroImage ? procedureImage(service.slug) : undefined
  const photo = artwork ?? service.heroImage
  const frame = frames.get(service.slug)
  const title = frame ? procedureTitle(service) : service.title
  const crop = artwork || service.composedHero ? service.slug : undefined
  const media = photo && frame ? <div className="procedure-photo" data-crop={crop}>
    <img src={photo} alt="" fetchPriority="high" />
  </div> : photo ? <ProcedurePhoto src={photo} crop={crop} /> : null
  const more = (service.description || service.summary || service.details.some(d => !d.role)) &&
    <InteriorLink href="#service-info" onClick={showInfo}>Подробнее</InteriorLink>
  const characteristics = !!service.characteristics?.length && <dl className="procedure-characteristics uppercase">
    {service.characteristics.map(({ name, value }, i) => <div key={i}>
      <dt>{name}</dt>
      <dd>{value}</dd>
    </div>)}
  </dl>

  if (!desktop) {
    return <div className="procedure-mobile" data-crop={frame ? service.slug : undefined}>
      <ServiceHeroSlider
        mobile
        active={{
          title,
          price,
          code: service.medicalCode,
          media,
          reviews,
        }}
        onMove={onNavigate}
      />
      {characteristics}
      {more}
    </div>
  }

  if (frame) {
    const [left, top, width, height] = service.composedHero ? frame : [840, 0, 1000, 775]
    const fadeTop = crop === 'body-contouring' || crop === 'post-plastic-surgery'
    return <section className="treatment uppercase" aria-label="Услуга">
      <CatalogueIntro title="Услуга" subtitle="Цены" description="Современные решения для вашей красоты" />
      <div className="treatment-stage" data-crop={crop}>
        {photo && <div className="treatment-art" aria-hidden="true">
          <div className="treatment-frame" style={{ left: left+'em', top: top+'em', width: width+'em', height: height+'em' }}>
            <img src={photo} alt="" fetchPriority="high" />
          </div>
          {fadeTop && <div className="treatment-fade treatment-top"><BlurLayers smooth /></div>}
          <div className="treatment-fade"><BlurLayers smooth /></div>
        </div>}
        <div className="treatment-copy">
          <div>
            <h2>{title}</h2>
            <div className="procedure-reviews">{reviews}</div>
            {service.medicalCode && <p className="mt-4 opacity-60">{service.medicalCode}</p>}
            {characteristics}
          </div>
          <div className="flex flex-col items-end">
            {price && <p className="treatment-price">{price}</p>}
            <ArrowLink href={bookingLink()}>Записаться</ArrowLink>
          </div>
        </div>
      </div>
    </section>
  }

  return <section className="interior-content uppercase" aria-label="Услуга">
    <DetailHero title={service.title} className="procedure-hero" media={media}
      actions={<>
        {price && <p>{price}</p>}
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
