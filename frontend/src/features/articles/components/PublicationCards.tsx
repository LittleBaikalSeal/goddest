import { useState } from 'react'
import { useDesktop } from '../../../shared/hooks/useDesktop'
import { MobileCarousel } from '../../../shared/ui/MobileCarousel'
import { Pagination } from '../../../shared/ui/Pagination'
import { SectionMarquee } from '../../../shared/ui/SectionMarquee'
import { BlurLayers } from '../../../shared/ui/BlurLayers'
import dateIcon from '../../../shared/assets/check.svg'
import { useArticles, type Card } from '../api'
import './PublicationCards.css'

export function Published({ date }: { date: string }) {
  const today = new Date().toLocaleDateString('ru-RU', { timeZone: 'Europe/Ulyanovsk' })
  const formatted = date.split('-').reverse().join('.')
  return <time dateTime={date} className="publication-date flex items-center rounded-full">
    <img src={dateIcon} alt="" />{formatted === today ? 'Сегодня' : formatted}
  </time>
}

function PublicationLink({ item, mobile = false }: { item: Card; mobile?: boolean }) {
  return <a href={`/articles/${item.slug}`} draggable={mobile ? false : undefined}
    className={mobile ? 'article-card' : 'publication relative isolate flex min-w-0 flex-col items-start justify-between overflow-hidden'}
    data-pinned={(mobile && item.pinned) || undefined} data-active={mobile || undefined}>
    <img className={mobile ? 'article-photo' : 'absolute -z-10 max-w-none'} src={item.image} alt="" loading="lazy" />
    {!mobile && <div className="publication-fade" aria-hidden="true"><BlurLayers /></div>}
    <Published date={item.published} />
    <div className="article-card-copy">
      <h3>{item.title}</h3>
      <p>{item.description}</p>
    </div>
  </a>
}

export function PublicationCards({ desktop, items }: { desktop: boolean; items: Card[] }) {
  return desktop ? <div className="grid gap-3 grid-cols-2">
    {items.map(item => <PublicationLink key={item.id} item={item} />)}
  </div> : <MobileCarousel items={items} paginationLabel="Страницы статей">
    {item => <PublicationLink item={item} mobile />}
  </MobileCarousel>
}

const relatedPageSize = 2

export function RelatedArticles({ variant, ids }: { ids: string[]; variant: 'device' | 'service' }) {
  const desktop = useDesktop()
  const [page, setPage] = useState(1)
  // The unpaginated feed includes the pinned card. Server pagination omits it for the catalogue banner.
  const { feed } = useArticles()
  const visible = feed?.items.filter(item => ids.includes(item.id))
  if (!visible?.length) return null
  const pageCount = Math.ceil(visible.length / relatedPageSize)
  const current = Math.min(page, pageCount)
  const items = desktop ? visible.slice((current - 1) * relatedPageSize, current * relatedPageSize) : visible

  return <section className="related-articles overflow-hidden" aria-label="Статьи">
    <SectionMarquee centered title="Статьи" subtitle={variant === 'device' ? 'Аппарат' : 'Новости'} />
    <div className="article-list uppercase">
      <PublicationCards desktop={desktop} items={items} />
      {desktop && <Pagination label="Страницы статей" page={current} pageCount={pageCount} onChange={setPage} />}
    </div>
  </section>
}
