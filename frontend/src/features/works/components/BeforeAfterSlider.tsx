
import { useId, useRef, useState } from 'react'
import { frameAspectRatio } from '../../../../../shared/work-frame.mjs'
import { FramedPhoto, type FramedImage } from './FramedPhoto'
import { GlassSurface } from './GlassSurface'
import moveIcon from '../assets/move.svg'
import './BeforeAfter.css'

type BeforeAfterProps = {
  before: string | FramedImage
  after: string | FramedImage
  title: string
  lazy?: boolean
  comparison?: number
  onComparisonChange?: (value: number) => void
  preview?: boolean
  liveGlass?: boolean
}

export function BeforeAfterSlider({ before, after, title, lazy = true, comparison, onComparisonChange, preview = false, liveGlass = !preview }: BeforeAfterProps) {
  const [localPosition, setPosition] = useState(50)
  const position = comparison ?? localPosition
  const captionId = useId()
  const figure = useRef<HTMLElement>(null)

  return (
    <figure ref={figure} style={{ aspectRatio: frameAspectRatio }} className="before-after relative isolate w-full overflow-hidden rounded-[min(5vw,96px)] bg-[#8c9a8c]">
      {/* Фотография ДО — справа */}
      {typeof before === 'string' ? <img
        src={before}
        alt={`${title}: до процедуры`}
        loading={lazy ? 'lazy' : 'eager'}
        decoding="async"
        draggable={false}
        className="before-after__image before-after__image--before"
      /> : <FramedPhoto photo={before} alt={`${title}: до процедуры`} lazy={lazy} />}

      {/* Фотография ПОСЛЕ — слева */}
      {typeof after === 'string' ? <img
        src={after}
        alt={`${title}: после процедуры`}
        loading={lazy ? 'lazy' : 'eager'}
        decoding="async"
        draggable={false}
        className="before-after__image before-after__image--after"
        style={{
          clipPath: `inset(0 ${100 - position}% 0 0)`,
        }}
      /> : (
        <div data-photo-layer className="pointer-events-none absolute inset-0" style={{ clipPath: `inset(0 ${100 - position}% 0 0)` }}>
          <FramedPhoto photo={after} alt={`${title}: после процедуры`} lazy={lazy} />
        </div>
      )}

      {/* Затемнение снизу */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 z-10 h-[39.2%] bg-gradient-to-t from-black/38 to-transparent"
      />

      {/* Заголовок */}
      <figcaption
        id={captionId}
        className="before-after__caption pointer-events-none absolute left-[7.11%] right-[7.11%] top-[7.62%] z-20 text-white"
      >
        Услуга: {title}
      </figcaption>

      {/* Подписи */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute bottom-[7.62%] left-[7.11%] right-[7.11%] z-20 flex items-end justify-between"
      >
        <span className="before-after__label">{liveGlass && <GlassSurface source={figure} variant="label" />}<span>После</span></span>
        <span className="before-after__label">{liveGlass && <GlassSurface source={figure} variant="label" />}<span>До</span></span>
      </div>

      {/* Разделитель */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 z-20 -translate-x-1/2 w-[2px] before-after__divider"
        style={{ left: `${position}%` }}
      >
        <span className="before-after__handle absolute left-1/2 top-1/2 flex -translate-x-1/2 -translate-y-1/2 items-center justify-center">
          {liveGlass && <GlassSurface source={figure} variant="handle" />}
          <span className="before-after__move"><img src={moveIcon} alt="" /></span>
        </span>
      </div>

      {/* Невидимый интерактивный ползунок */}
      {!preview && <input
        className="before-after-range absolute inset-0 z-30 m-0 size-full cursor-ew-resize opacity-0"
        type="range"
        min="0"
        max="100"
        step="1"
        value={position}
        aria-label={`Сравнить до и после: ${title}`}
        aria-describedby={captionId}
        aria-valuetext={`После: ${position}%, до: ${100 - position}%`}
        onChange={(event) => (onComparisonChange ?? setPosition)(Number(event.target.value))}
      />}
    </figure>
  )
}
