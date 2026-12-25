import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import { useCatalogueSearch } from '../../shared/hooks/useCatalogueSearch'
import { useDesktop } from '../../shared/hooks/useDesktop'
import { Pagination } from '../../shared/ui/Pagination'
import { CatalogueMessage } from '../../shared/ui/CatalogueToolbar'
import { PageHeading } from '../../shared/ui/PageHeading'
import { SectionMarquee } from '../../shared/ui/SectionMarquee'
import { ArrowIcon } from '../../shared/ui/ArrowLink'
import { InteriorLink } from '../../shared/ui/InteriorLink'
import { bookingLink } from '../booking'
import { formatPoints, type BonusOffer } from '../loyalty'
import bonusService from './assets/bonus-service.webp'
import { fetchPrices } from './api'
import type { PriceCategory, PriceList } from './model'
import { pricePaths, priceRows } from './priceGroups'
import { PriceFilters } from './PriceFilters'
import { PricePhoto, PricePhotos } from './PricePhoto'
import { usePriceNavigation } from './usePriceNavigation'
import './Prices.css'

type PublicPrices = { mode: 'procedure'; slug: string } | { mode?: 'page' | 'catalogue'; slug?: never }
type PricesProps = PublicPrices | { mode: 'bonus'; offers: BonusOffer[] }
type Mode = NonNullable<PricesProps['mode']>

type Row = {
  id: string
  title: string
  value: string
  code: string
  isNew?: boolean
  duration?: string
  description?: string
  oldPrice?: string
  href?: string
  image: string | null
  serviceImage?: string | null
  path?: PriceCategory[]
  photoPlacements?: { categoryId: string }[]
}

export function Prices(props: PricesProps) {
  if (props.mode === 'bonus') {
    const rows = props.offers.map(({ id, title, points, slug, medicalCode, image }) => ({
      id, title, value: formatPoints(points), href: '/loyalty/' + slug, code: medicalCode, image: image || bonusService,
    }))
    return <section className="service-prices" data-bonus aria-label="Услуги за баллы">
      <SectionMarquee title="Услуги" subtitle="Другие" centered />
      <div className="catalogue-content"><PriceTable mode="bonus" rows={rows} /></div>
    </section>
  }
  return <PriceSection key={props.slug} {...props} />
}

function PriceSection({ mode = 'page', slug }: PublicPrices) {
  const [list, setList] = useState<PriceList>()
  const [error, setError] = useState(false)
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    void fetchPrices(slug, signal).then(data => {
      if (!signal.aborted) setList(data)
    }).catch(() => {
      if (!signal.aborted) setError(true)
    })
    return () => controller.abort()
  }, [slug, attempt])

  const individual = mode === 'procedure'
  const visit = usePriceNavigation(individual, !!list || error)
  const initial = individual && list?.categories.some(c => c.id === visit.category) ? visit.category : ''
  if (individual && list?.items.length === 0) return null
  return <section tabIndex={individual ? -1 : undefined} id={individual && (list || error) ? 'prices' : undefined} className={mode === 'page' ? 'general-prices' : 'service-prices'} aria-label="Цены">
    {mode === 'procedure' && <SectionMarquee title="Цены" subtitle="Прайс" centered />}
    {mode === 'page' && <PageHeading title="Цены" subtitle="Инфо" />}
    <div className={mode === 'page' ? 'interior-content' : 'catalogue-content'}>
      {error && <CatalogueMessage>Не удалось загрузить прайс.{' '}
        <button type="button" className="cursor-pointer underline" onClick={() => {
          setError(false)
          setAttempt(n => n + 1)
        }}>Повторить</button>
      </CatalogueMessage>}
      {!error && !list && <CatalogueMessage>Загружаем прайс…</CatalogueMessage>}
      {list && <PricePhotos><PriceResults key={visit.key} initial={initial} mode={mode} list={list} /></PricePhotos>}
    </div>
  </section>
}

function PriceResults({ mode, list, initial }: { initial: string; mode: NonNullable<PublicPrices['mode']>; list: PriceList }) {
  const individual = mode === 'procedure'
  const paths = useMemo(() => pricePaths(list.categories), [list.categories])
  const root = individual ? paths.get(initial)?.[0].id : list.categories[0]?.id
  const { query, terms, category, setCategory, setQuery } = useCatalogueSearch(root ?? '')
  const [target, setTarget] = useState(initial)
  const rows = priceRows(list, paths, category, terms, target)
  const start = target && target !== root ? rows.findIndex(row => row.path.some(c => c.id === target)) : -1
  if (!list.items.length) return <CatalogueMessage>Прайс пока пуст.</CatalogueMessage>
  return <>
    <PriceFilters categories={list.categories} category={category} showAll={individual}
      query={query} onQuery={value => { setTarget(''); setQuery(value) }}
      onCategory={id => { setTarget(''); setCategory(id) }} />
    <PriceTable key={category + ':' + query} mode={mode} rows={rows} start={start} categories={list.categories} category={category} />
  </>
}

function headings(path: PriceCategory[] = [], previous: PriceCategory[] = [], active?: string) {
  return path.filter((c, i) => c.id !== active && c.id !== previous[i]?.id && c.title !== path[i - 1]?.title)
}

function PriceTable({ mode, rows, categories = [], category, start = -1 }: {
  mode: Mode; rows: Row[]; categories?: PriceList['categories']; category?: string; start?: number
}) {
  const [page, setPage] = useState<number>()
  const desktop = useDesktop()
  const catalogue = mode !== 'page'
  const mobileCatalogue = catalogue && !desktop
  const pageSize = mobileCatalogue ? (mode === 'catalogue' ? 3 : 4) : 8
  const pageCount = Math.max(1, Math.ceil(rows.length / pageSize))
  const currentPage = Math.min(page ?? 1 + Math.floor(Math.max(0, start) / pageSize), pageCount)
  const visible = catalogue ? rows.slice((currentPage - 1) * pageSize, currentPage * pageSize) : rows

  // Reserve the complete grid only when navigating between pages.
  const slots = catalogue && (pageCount > 1 || mode === 'bonus') ? pageSize : visible.length

  const columnSize = mobileCatalogue ? slots : Math.ceil(slots / 2)
  if (!rows.length) return <CatalogueMessage>Услуги не найдены.</CatalogueMessage>
  return <>
    <ul className="price-table" style={{
      '--price-rows': columnSize,
    } as CSSProperties}>
      {visible.map((row, index) => {
        const previous = visible[index - 1]?.path
        const titles = headings(row.path, index === columnSize ? undefined : previous, category)
        const target = index + (currentPage - 1) * pageSize === start
        return <li key={row.id} data-price-id={mode === 'bonus' ? undefined : row.id}>
          {titles.length > 0 && <h3 className="price-section" tabIndex={-1} data-price-target={target || undefined}>
            {titles.map(c => <span key={c.id} data-continuation={previous?.includes(c) || undefined}>{c.title}</span>)}
          </h3>}
          <PriceRow row={row} mobileCatalogue={mobileCatalogue} category={category} categories={categories}
            target={target && !titles.length} />
        </li>
      })}
    </ul>
    {catalogue && <Pagination label="Страницы каталога" page={currentPage} pageCount={pageCount}
      compact={mobileCatalogue} onChange={setPage} />}
  </>
}

function PriceRow({ row, mobileCatalogue, categories, category, target }: {
  row: Row; mobileCatalogue: boolean; categories: PriceCategory[]; category?: string; target: boolean
}) {
  const { title, value, code, oldPrice, href, image, serviceImage, photoPlacements, isNew, duration, description } = row
  return <div className="price-row" tabIndex={target ? -1 : undefined} data-price-target={target || undefined}>
    {photoPlacements ? <PricePhoto image={image} serviceImage={serviceImage} placements={photoPlacements}
      categories={categories} categoryId={category} /> : image && <img src={image} alt="" loading="lazy" />}
    <div className="price-table-label">
      <p title={title}>{href ? <a className="hover:underline" href={href}>{title}</a> : title}</p>
      {description && <span className="price-description">{description}</span>}
      {duration && <span>{duration}</span>}
      {(isNew || (!mobileCatalogue && code)) && <small>
        {isNew && <span className="price-new inline-block rounded-full bg-primary-dark px-2 py-0.5 text-white">Новинка</span>}
        {!mobileCatalogue && code}
      </small>}
    </div>
    <div className="price-meta">
      {mobileCatalogue && code && <small className="price-code">{code}</small>}
      {value && <span className="price-table-value"><span>{value}</span>{oldPrice && <> <del>{oldPrice}</del></>}</span>}
    </div>
    {mobileCatalogue ? (
      <a className="price-book button-feedback button-feedback-dark" href={bookingLink(href)} aria-label={`Записаться на услугу «${title}»`}>
        <ArrowIcon light />
      </a>
    ) : <InteriorLink href={bookingLink(href)}>Записаться</InteriorLink>}
  </div>
}
