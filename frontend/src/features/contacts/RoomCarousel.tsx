import { useCarouselDrag } from '../../shared/hooks/useCarouselDrag'
import { GlassArrows } from '../../shared/ui/glass/GlassArrowButton'

// Centers, sizes and depth in the 1856 × 615 Figma stage.
const poses = [
  { x: 0, y: 307.98, width: 1144, height: 583.259, depth: 92, angle: 0, zoom: 1.0414 },
  { x: 668, y: 309.19, width: 509.84, height: 509.84, depth: -80, angle: 30, zoom: 1.0924 },
  { x: 1011, y: 304.71, width: 435.418, height: 435.418, depth: -400, angle: 45, zoom: 1.106 },
]

function roomStyle(offset: number) {
  const distance = Math.min(2.5, Math.abs(offset))
  const side = Math.sign(offset)
  const start = Math.min(1, Math.floor(distance))
  const progress = Math.min(1, distance - start)
  const value = (key: keyof typeof poses[number]) =>
    poses[start][key] * (1 - progress) + poses[start + 1][key] * progress
  return {
    width: value('width') + 'em',
    height: value('height') + 'em',
    transform: `translate3d(${side * value('x')}em, ${value('y')}em, ${value('depth')}em) translate(-50%, -50%) rotateY(${side * value('angle')}deg)`,
    opacity: Math.min(1, (2.5 - distance) * 2),
    zIndex: Math.round(100 * (3 - distance)),
    '--zoom': value('zoom'),
  }
}

export function RoomCarousel({ rooms, initial }: { rooms: string[]; initial: number }) {
  const { deck, position, align, gestures } = useCarouselDrag(rooms.length, () => -.25, { mouseDrag: true, duration: 400 })
  const current = Math.round(position)
  const wrap = (index: number) => ((index % rooms.length) + rooms.length) % rooms.length
  const active = wrap(initial + current)

  return <div ref={deck} {...gestures} className="room-carousel" role="region" aria-roledescription="карусель"
    aria-label="Интерьеры клиники" tabIndex={0} onKeyDown={event => {
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
      event.preventDefault()
      align(current + (event.key === 'ArrowLeft' ? -1 : 1))
    }}>
    <div className="room-track">
      {rooms.map((src, index) => {
        const offset = wrap(index - initial - position + rooms.length / 2) - rooms.length / 2
        return <div key={src} style={roomStyle(offset)} className="room-slide" aria-hidden={index !== active}>
          <img src={src} draggable={false} alt={index === active ? 'Интерьер клиники' : ''} />
        </div>
      })}
    </div>
    {rooms.length > 1 && <div className="room-arrows glass-arrows-scaled">
      <GlassArrows previousLabel="Предыдущее фото" nextLabel="Следующее фото"
        onMove={step => align(current + step)} />
    </div>}
    <span className="sr-only" aria-live="polite">Фото {active + 1} из {rooms.length}</span>
  </div>
}
