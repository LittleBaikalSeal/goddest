import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { useDesktop } from '../../shared/hooks/useDesktop'
import { CategoryFilters } from '../../shared/ui/CategoryFilters'
import { Pagination } from '../../shared/ui/Pagination'
import { CatalogueMessage, CatalogueToolbar } from '../../shared/ui/CatalogueToolbar'
import { PageHeading } from '../../shared/ui/PageHeading'
import { SectionMarquee } from '../../shared/ui/SectionMarquee'
import bonusService from './assets/bonus-service.webp'
import consultation from './assets/consultation-thumb.webp'
import { bonusLinks, bonusPrices, priceCategories, consultations, consultationSlugs, consultationCode, type Price } from './data'
import { InteriorLink } from '../../shared/ui/InteriorLink'
import './Prices.css'

const consultationLinks = new Map(consultations.map(([title], index) => [title, '/services/' + consultationSlugs[index]]))
const servicesCatalogueOrder = ['integrative', 'online-integrative', 'expert', 'cosmetologist-integrative',
  'follow-up-yakubovskaya', 'initial', 'follow-up', 'cosmetologist']
const servicesCatalogueEntries = [
  ...servicesCatalogueOrder.map(slug => consultations[consultationSlugs.indexOf(slug)]),
  ...consultations.filter((_, index) => !servicesCatalogueOrder.includes(consultationSlugs[index])),
]
const pageSize = 8

type PricesProps =
  | { mode?: 'page' | 'catalogue' | 'bonus'; entries?: never }
  | { mode: 'related' | 'section'; entries: readonly Price[] }

export function Prices({ mode = 'page', entries }: PricesProps) {
  const bonus = mode === 'bonus'
  const section = mode === 'section'
  const related = mode === 'related' || bonus
  const catalogue = mode === 'catalogue' || related
  const [category, setCategory] = useState(priceCategories[0])
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(1)
  const desktop = useDesktop()
  const paginate = desktop && (mode === 'catalogue' || bonus)
  const content = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (bonus || !catalogue || !desktop) return
    const group = content.current?.querySelector('.catalogue-toolbar [role="group"]')
    if (!group) return

    // Keep partially visible pills in the scroll layout and keyboard order.
    const observer = new IntersectionObserver(entries => {
      for (const { target, intersectionRect, boundingClientRect } of entries) {
        target.toggleAttribute('data-clipped', Math.round(intersectionRect.width) < Math.round(boundingClientRect.width))
      }
    }, { root: group, threshold: 1 })
    for (const button of group.children) observer.observe(button)
    function reveal({ target }: Event) {
      if (target instanceof HTMLButtonElement) target.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    }
    group.addEventListener('focusin', reveal)
    return () => {
      group.removeEventListener('focusin', reveal)
      observer.disconnect()
    }
  }, [bonus, catalogue, desktop])

  const links = bonus ? bonusLinks : consultationLinks
  const matching = bonus ? bonusPrices : (category === priceCategories[0] ? entries ?? (paginate ? servicesCatalogueEntries : consultations) : []).filter(([title, value, code = consultationCode]) =>
    [title, value, code].some(text => text?.toLocaleLowerCase('ru').includes(query.trim().toLocaleLowerCase('ru'))))
  const pageCount = Math.max(1, Math.ceil(matching.length / pageSize))
  const currentPage = Math.min(page, pageCount)
  const visible = paginate ? matching.slice((currentPage - 1) * pageSize, currentPage * pageSize) : matching
  return (
    <section className={section ? 'interior-section' : catalogue ? 'service-prices' : undefined} data-paginated={paginate || undefined} data-bonus={bonus || undefined} aria-label={bonus ? "Услуги за баллы" : "Цены"}>
      {related ? <SectionMarquee title="Услуги" subtitle="Другие" centered={bonus} /> : section ? <SectionMarquee title="Цены" subtitle="Прайс" /> : !catalogue && <PageHeading title="Цены" subtitle="Инфо" />}
      <div ref={content} className={`${catalogue ? 'catalogue-content' : 'interior-content'} ${section ? 'price-table-section' : ''}`}>
        {!bonus && <CatalogueToolbar label="Найти услугу в прайсе" query={query} onChange={value => { setQuery(value); setPage(1) }}>
          <CategoryFilters label="Категории услуг" categories={priceCategories} active={category} onChange={value => { setCategory(value); setPage(1) }} />
        </CatalogueToolbar>}
        <ul className="price-table" style={{ "--price-rows": paginate ? pageSize / 2 : Math.max(1, Math.ceil(visible.length / 2)) } as CSSProperties}>
          {visible.map(([title, value, code = consultationCode, oldPrice], index) => <li key={bonus ? index : title}>
            <img src={bonus ? bonusService : consultation} alt="" loading="lazy" />
            <div className="price-table-label"><p title={title}>{links.has(title)
              ? <a className="hover:underline" href={links.get(title)}>{title}</a>
              : title}</p>{code && <small>{catalogue && title === consultations[0][0] && <span className="price-new mr-2 inline-block rounded-full bg-primary-dark px-2 py-0.5 text-white">Новинка</span>}{code}</small>}</div>
            {value && <span className="price-table-value">{value} {oldPrice && <del>{oldPrice}</del>}</span>}
            <InteriorLink href={bonus ? links.get(title) + '#booking' : '#booking'}>Записаться</InteriorLink>
          </li>)}
        </ul>
        {!matching.length && <CatalogueMessage>Услуги не найдены.</CatalogueMessage>}
        {paginate && <Pagination label="Страницы каталога" variant="compact"
          page={currentPage} pageCount={pageCount} onChange={setPage} />}
        {section && <InteriorLink dark className="ml-auto w-fit" href="/prices">Посмотреть все цены</InteriorLink>}
      </div>
    </section>
  )
}
