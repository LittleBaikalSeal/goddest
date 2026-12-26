import { useState } from 'react'
import { fetchList } from '../../shared/api/fetchList'
import { isRecord, isText } from '../../shared/api/validation'
import { usePolling } from '../../shared/hooks/usePolling'
import { bookingLink } from '../booking'
import { useDesktop } from '../../shared/hooks/useDesktop'
import { BlurLayers } from '../../shared/ui/BlurLayers'
import { InteriorLink } from '../../shared/ui/InteriorLink'
import { SectionMarquee } from '../../shared/ui/SectionMarquee'
import { educationArtwork, type Artwork } from './desktopData'
import { Diplomas, EducationText } from './AboutContent'
import './AboutDesktop.css'
import './AboutPage.css'

export function AboutArtwork({ artwork, eager = false }: { artwork: Artwork; eager?: boolean }) {
  const { src, frame: [left, top, width, height], crop, rotation = 0, opacity } = artwork
  return <div className="about-artwork" aria-hidden="true" style={{
    left: `${left}em`, top: `${top}em`, width: `${width}em`, height: `${height}em`,
    rotate: `${rotation}deg`, opacity, scale: artwork.mirror ? '-1 1' : undefined,
    filter: artwork.grayscale ? 'grayscale(1)' : undefined,
  }}>
    <img src={src} alt="" decoding="async" fetchPriority={eager ? 'high' : undefined} loading={eager ? 'eager' : 'lazy'} style={crop ? { transform: crop } : undefined} />
  </div>
}

function hasDiplomas(value: unknown): value is { id: string; diplomas: string[] } {
  return isRecord(value) && isText(value.id) && Array.isArray(value.diplomas)
    && value.diplomas.every(src => isText(src) && src.startsWith('/api/v1/media/specialists/'))
}

async function clinicDiplomas(signal: AbortSignal) {
  const people = await fetchList('/api/v1/specialists', signal, hasDiplomas)
  const documents = new Map<string, string>()
  for (const person of people) for (const url of person.diplomas) {
    // The owner in the public URL may differ for the same asset.
    const asset = url.split('/').at(-3)
    if (asset && !documents.has(asset)) documents.set(asset, url)
  }
  return [...documents.values()]
}

function ClinicEducation() {
  const [attempt, retry] = useState(0)
  const { items, error } = usePolling(clinicDiplomas, 60_000, attempt)
  if (items === null) return error
    ? <button className="button-feedback" onClick={() => retry(value => value + 1)}>Повторить загрузку дипломов</button>
    : <p className="sr-only" role="status">Загружаем дипломы…</p>
  return <EducationSection certificates={items} personal={false} />
}

export function Education({ diplomas }: { diplomas?: string[] }) {
  return diplomas ? <EducationSection certificates={diplomas} personal /> : <ClinicEducation />
}

function EducationSection({ personal, certificates }: { personal: boolean; certificates: string[] }) {
  const desktop = useDesktop()
  if (!certificates.length) return null
  const title = personal ? 'Дипломы' : 'Безопасность'
  const subtitle = personal ? 'Квалификация' : 'Врачи'
  if (desktop) return <section className={personal ? 'about-desktop about-desktop-section' : 'about-desktop-section'}>
    <SectionMarquee centered title={personal ? title : 'Космецевтика'} subtitle={personal ? subtitle : 'Уход'} />
    <div className="about-education about-frame">
      <div className="about-education-copy">
        <div className="about-education-fade" aria-hidden="true"><BlurLayers /></div>
        <AboutArtwork artwork={educationArtwork} />
        <EducationText />
        <InteriorLink href={bookingLink()}>Консультация</InteriorLink>
      </div>
      <Diplomas certificates={certificates} />
    </div>
  </section>

  return <section className="about-mobile-section about-mobile-education">
    <SectionMarquee centered title={title} subtitle={subtitle} />
    <div className="about-mobile-qualification">
      <EducationText />
      <div className="about-mobile-portrait">
        <img src={educationArtwork.src} width={1050} height={1400} alt="" loading="lazy" decoding="async" />
        <div className="about-fade"><BlurLayers /></div>
      </div>
      <InteriorLink href={bookingLink()} className="interior-button-fixed">Консультация</InteriorLink>
    </div>
    <Diplomas certificates={certificates} />
  </section>
}
