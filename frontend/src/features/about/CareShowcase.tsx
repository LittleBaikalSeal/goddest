import { useState } from 'react'
import { fetchList } from '../../shared/api/fetchList'
import { isHttpUrl, isMediaUrl, isRecord, isText } from '../../shared/api/validation'
import { useCarouselDrag } from '../../shared/hooks/useCarouselDrag'
import { usePolling } from '../../shared/hooks/usePolling'
import { BlurLayers } from '../../shared/ui/BlurLayers'
import { GlassArrowButton, GlassArrows } from '../../shared/ui/glass/GlassArrowButton'
import { rubles } from '../services'
import { fallbackShop } from './shop'
import { CareHeading } from './AboutContent'

type Product = { id: string; title: string; image: string; amount: number | null; url: string | null }

function isProduct(value: unknown): value is Product {
  return isRecord(value) && isText(value.id) && isText(value.title) && isMediaUrl(value.image) &&
    (value.url === null || isHttpUrl(value.url)) &&
    (value.amount === null || (typeof value.amount === 'number' && Number.isSafeInteger(value.amount) && value.amount >= 0))
}

const load = (signal: AbortSignal) => fetchList('/api/v1/products', signal, isProduct)
const wrap = (index: number, count: number) => (index % count + count) % count

function Controls({ move }: { move: (direction: -1 | 1) => void }) {
  return <div className="about-carousel-arrows glass-arrows-scaled">
    <GlassArrows plain previousLabel="Предыдущий товар" nextLabel="Следующий товар" onMove={move} />
  </div>
}

// The artwork defines four display slots, independent of the order in the catalogue.
const slots = [
  { photo: [122, 304, 273, 816], price: [307, 485], arrowX: 210.57 },
  { photo: [565, 260, 279, 860], price: [494, 712], arrowX: 668.57 },
  { photo: [1008, 270, 291, 850], price: [1257, 387], arrowX: 1120.57 },
  { photo: [1452, 257, 302, 863], price: [1399, 638], arrowX: 1561.57 },
]

function DesktopProducts({ products }: { products: Product[] }) {
  const [offset, setOffset] = useState(0)
  const count = Math.min(slots.length, products.length)
  const shift = (slots.length - count) * 222
  return <div className="about-care about-frame">
    <div className="about-care-ribbons" aria-hidden="true" />
    <div className="about-care-heading"><CareHeading /></div>
    {slots.slice(0, count).map(({ photo, price, arrowX }, index) => {
      const [x, y, width, height] = photo
      const [priceX, priceY] = price
      const item = products[wrap(offset + index, products.length)]
      const url = item.url ?? fallbackShop
      const label = item.amount !== null ? rubles(item.amount) : null
      return <div key={item.id}>
        <img className="about-care-product" src={item.image} alt={item.title} loading="lazy" decoding="async"
          style={{ left: (x + shift) + 'em', top: y + 'em', width: width + 'em', height: height + 'em' }} />
        {label && <div className="about-care-price" style={{ left: (priceX + shift) + 'em', top: priceY + 'em' }}>
          {url ? <a href={url} aria-label={item.title + ' — ' + label}><span>{label} ↗</span></a> : <span>{label}</span>}
        </div>}
        <div className="about-care-arrow glass-arrows-scaled" style={{ left: (arrowX + shift) + 'em' }}>
          <GlassArrowButton plain direction="right" ariaLabel={'Подробнее о товаре «' + item.title + '»'}
            disabled={!url} onClick={url ? () => window.location.assign(url) : undefined} />
        </div>
      </div>
    })}
    <div className="about-care-fade" aria-hidden="true" />
    {products.length > count && <Controls move={direction => setOffset(n => n + direction)} />}
  </div>
}

// Each node keeps its virtual index across the seam. Only mount new nodes off screen.
const motion = {
  renderKey: Math.round,
  draw(deck: HTMLDivElement, position: number) {
    for (const slide of deck.querySelectorAll<HTMLElement>('[data-slot]')) {
      const distance = Number(slide.dataset.slot) - position
      const x = deck.childElementCount === 1 ? 0 : -21.2 + distance * 46
      const scale = 1 - .095 * distance
      slide.style.transform = `translate3d(${x}%,0,0) scale(${scale})`
      slide.style.opacity = String(Math.max(0, Math.min(1, 1 + distance, 2 - distance)))
    }
  },
}

function MobileProducts({ products }: { products: Product[] }) {
  const multiple = products.length > 1
  const { deck, gestures, position, step } = useCarouselDrag(products.length, () => -.46, {
    duration: 720, mouseDrag: true, motion, easing: t => 1 - (1 - t) ** 2,
  })
  const active = multiple ? Math.round(position) : 0
  const front = products[wrap(active, products.length)]
  return <div className="about-mobile-care">
    <CareHeading productUrl={front.url ?? fallbackShop} />
    <div className="about-products about-carousel" role="region" aria-label="Средства для домашнего ухода"
      tabIndex={multiple ? 0 : undefined} onKeyDown={event => {
        if (!multiple || !['ArrowLeft', 'ArrowRight'].includes(event.key)) return
        event.preventDefault()
        step(event.key === 'ArrowLeft' ? -1 : 1)
      }}>
      <div className="about-carousel-deck" ref={deck} {...gestures}>
        {(multiple ? [-1, 0, 1, 2] : [0]).map(offset => {
          const index = active + offset
          const item = products[wrap(index, products.length)]
          return <div key={index} data-slot={index} className="about-product" aria-hidden={offset !== 0}>
            <img src={item.image} alt={item.title} draggable={false} loading="lazy" decoding="async" />
            {item.amount !== null && <span className="about-price">{rubles(item.amount)}</span>}
          </div>
        })}
      </div>
      <div className="about-fade" aria-hidden="true"><BlurLayers smooth /></div>
      {multiple && <Controls move={step} />}
      <span className="sr-only" role="status">{front.title}</span>
    </div>
  </div>
}

export function CareShowcase({ desktop = false }: { desktop?: boolean }) {
  const { items, error } = usePolling(load, 60_000)
  if (!items) return <p className="text-center text-base" role="status">
    {error ? 'Не удалось загрузить товары. Повторим попытку автоматически.' : 'Загружаем товары…'}
  </p>
  if (!items.length) return <p className="text-center text-base">Сейчас нет товаров.</p>
  return desktop ? <DesktopProducts products={items} /> : <MobileProducts products={items} key={items.length} />
}
