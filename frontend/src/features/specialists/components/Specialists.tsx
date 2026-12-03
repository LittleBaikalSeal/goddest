import { useRef, useState } from 'react'
import { SectionActions } from '../../../shared/ui/SectionActions'
import { SectionMarquee } from '../../../shared/ui/SectionMarquee'
import { GlassIconButton } from '../../../shared/ui/glass/GlassIconButton'
import { useTrackpadSwipe } from '../../../shared/hooks/useTrackpadSwipe'
import maryam from '../assets/yakubovskaya-full.webp'
import victoria from '../assets/tegerlina.webp'
import preview from '../assets/preview.webp'
import play from '../assets/play-large.svg'
import arrow from '../assets/next.svg'
import { drawPortraitBackdrop } from './drawPortraitBackdrop'
import './Specialists.css'

const profiles = [
  { surname: 'Якубовская', given: 'Марьям Маратовна', photo: maryam, description: 'Врач-косметолог, дерматолог, терапевт.' },
  { surname: 'Тегерлина', given: 'Виктория Витальевна', photo: victoria },
]

export function Specialists() {
  const [index, setIndex] = useState(0)
  const stage = useRef<HTMLDivElement>(null)
  const current = profiles[index]
  const next = profiles[1 - index]
  const advance = () => setIndex(previous => 1 - previous)
  useTrackpadSwipe(stage, advance)

  return (
    <section id="specialists" aria-labelledby="specialists-heading" className="specialists overflow-hidden pb-16 md:pb-32">
      <h2 id="specialists-heading" className="sr-only">Специалисты</h2>
      <SectionMarquee title="Специалисты" subtitle="Карточки" />
      <div ref={stage} className="specialists-stage">
        <div className="specialist-ribbons" aria-hidden="true"><i /><i /><i /></div>
        <img className="specialist-secondary" src={next.photo} alt="" loading="lazy" />
        <button className="specialist-next-name" onClick={advance}>{next.surname} {next.given}</button>
        <img className="specialist-primary" src={current.photo} alt="" loading="lazy" />
        <div className="specialist-fade" />
        <div className="specialist-intro" aria-live="polite">
          <h3>{current.surname}<br />{current.given}</h3>
          {current.description && <p>{current.description}</p>}
          <SectionActions title={current.surname + ' ' + current.given} description={current.description} />
        </div>
        {index === 0 && <>
          <div className="specialist-tags">{['Дерматолог', 'Врач-косметолог', 'Терапевт'].map(role => <span key={role}>{role}</span>)}</div>
          <div className="specialist-video">
            <img className="specialist-video-still" src={preview} alt="" loading="lazy" />
            <GlassIconButton backgroundRef={stage} drawBackdrop={drawPortraitBackdrop} disabled ariaLabel="Видео специалиста пока недоступно"><img src={play} alt="" /></GlassIconButton>
          </div>
        </>}
        <div className="specialist-next"><GlassIconButton backgroundRef={stage} drawBackdrop={drawPortraitBackdrop} onClick={advance} ariaLabel={'Показать специалиста ' + next.surname}><img src={arrow} alt="" /></GlassIconButton></div>
      </div>
    </section>
  )
}
