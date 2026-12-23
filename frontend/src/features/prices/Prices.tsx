import { bookingLink } from '../booking'
import { matchesSearch, searchText } from '../../../../shared/search.mjs'
import { useCatalogueSearch } from '../../shared/hooks/useCatalogueSearch'
import { priceText, rubles, type Catalogue, type Service } from '../services'
import { useMemo, useState, type CSSProperties } from 'react'
import { useDesktop } from '../../shared/hooks/useDesktop'
import { CategoryFilters } from '../../shared/ui/CategoryFilters'
import { Pagination } from '../../shared/ui/Pagination'
import { CatalogueMessage, CatalogueToolbar } from '../../shared/ui/CatalogueToolbar'
import { PageHeading } from '../../shared/ui/PageHeading'
import { SectionMarquee } from '../../shared/ui/SectionMarquee'
import bonusService from './assets/bonus-service.webp'
import consultation from './assets/consultation-thumb.webp'
import { formatPoints, type BonusOffer } from '../loyalty'
import { ArrowIcon } from '../../shared/ui/ArrowLink'
import { InteriorLink } from '../../shared/ui/InteriorLink'
import './Prices.css'

type PricesProps =
  | { mode: 'bonus'; offers: BonusOffer[]; data?: never; service?: never }
  | { offers?: never; mode?: 'page' | 'catalogue' | 'procedure' | 'other'; data: Catalogue; service?: Service }

type Row = {
  id: string
  title: string
  value?: string
  code?: string
  oldPrice?: string
  href?: string
  image?: string
}

function rows(data: Catalogue, service?: Service) {
  return data.services
    .filter((s) => s.id !== service?.id)
    .map((s) => {
      const value = priceText(s)
      return {
        categoryId: s.categoryId,
        text: searchText(s.title, value, s.medicalCode),
        id: s.id,
        title: s.title,
        value,
        code: s.medicalCode,
        oldPrice: rubles(s.oldAmount),
        href: '/services/' + s.slug,
        image: s.cardImage || undefined,
      }
    })
}

export function Prices({ mode = 'page', data, service, offers }: PricesProps) {
  const bonus = mode === 'bonus'
  const procedure = mode === 'procedure'
  const other = mode === 'other' || procedure || bonus
  const catalogue = mode === 'catalogue' || other
  const groups = data?.['service-categories'] ?? []
  const { query, terms, category, setCategory, setQuery } = useCatalogueSearch(service?.categoryId ?? groups[0]?.id ?? '')
  const prices = useMemo(() => data ? rows(data, procedure ? undefined : service) : [], [data, service, procedure])
  const [page, setPage] = useState(1)
  const desktop = useDesktop()
  const mobileCatalogue = catalogue && !desktop
  const pageSize = mobileCatalogue ? (other ? 4 : 3) : 8
  const paginate = mobileCatalogue || (desktop && (mode === 'catalogue' || procedure || bonus))
  const matching: Row[] = offers
    ? offers.map(({ id, title, points, slug, medicalCode, image }) => ({
        id, title, value: formatPoints(points), href: '/loyalty/' + slug, code: medicalCode, image: image || undefined,
      }))
    : prices.filter(row => (!category || row.categoryId === category) && matchesSearch(row.text, terms))
  const pageCount = Math.max(1, Math.ceil(matching.length / pageSize))
  const currentPage = Math.min(page, pageCount)
  const visible = paginate ? matching.slice((currentPage - 1) * pageSize, currentPage * pageSize) : matching
  return (
    <section
      className={catalogue ? 'service-prices' : undefined}
      data-paginated={paginate || undefined}
      data-bonus={bonus || undefined}
      aria-label={bonus ? 'Услуги за баллы' : 'Цены'}
    >
      {procedure ? (
        <SectionMarquee title="Цены" subtitle="Прайс" centered />
      ) : other && (desktop || bonus) ? (
        <SectionMarquee title="Услуги" subtitle="Другие" centered={bonus} />
      ) : (
        !catalogue && <PageHeading title="Цены" subtitle="Инфо" />
      )}
      <div className={catalogue ? 'catalogue-content' : 'interior-content'}>
        {!bonus && (
          <CatalogueToolbar
            label="Найти услугу в прайсе"
            query={query}
            onChange={(value) => {
              setQuery(value)
              setPage(1)
            }}
          >
            <CategoryFilters
              label="Категории услуг"
              categories={groups.map((g) => g.id)}
              getLabel={(id) => groups.find((g) => g.id === id)!.title}
              active={category}
              onChange={(value) => {
                setCategory(value)
                setPage(1)
              }}
            />
          </CatalogueToolbar>
        )}
        <ul
          className="price-table"
          style={{
            '--price-rows': mobileCatalogue ? pageSize : paginate ? pageSize / 2 : Math.max(1, Math.ceil(visible.length / 2)),
          } as CSSProperties}
        >
          {visible.map(({ id, title, value, code, oldPrice, href, image }) => (
            <li key={id}>
              <img src={image ?? (bonus ? bonusService : consultation)} alt="" loading="lazy"
                data-consultation={mobileCatalogue && !image || undefined} />
              <div className="price-table-label">
                <p title={title}>
                  {href ? (
                    <a className="hover:underline" href={href}>
                      {title}
                    </a>
                  ) : (
                    title
                  )}
                </p>
                {code && (
                  <small>
                    {catalogue && href === '/services/integrative' && (
                      <span className="price-new mr-2 inline-block rounded-full bg-primary-dark px-2 py-0.5 text-white">
                        Новинка
                      </span>
                    )}
                    {mobileCatalogue ? <span className="price-code">{code}</span> : code}
                  </small>
                )}
              </div>
              {value && (
                <span className="price-table-value">
                  {value} {oldPrice && <del>{oldPrice}</del>}
                </span>
              )}
              {mobileCatalogue ? (
                <a className="price-book button-feedback button-feedback-dark" href={bookingLink(bonus ? href : undefined)} aria-label={`Записаться на услугу «${title}»`}>
                  <ArrowIcon light />
                </a>
              ) : <InteriorLink href={bookingLink(bonus ? href : undefined)}>Записаться</InteriorLink>}
            </li>
          ))}
        </ul>
        {!matching.length && <CatalogueMessage>Услуги не найдены.</CatalogueMessage>}
        {paginate && (
          <Pagination
            label="Страницы каталога"
            page={currentPage}
            pageCount={pageCount}
            compact={mobileCatalogue}
            onChange={setPage}
          />
        )}
      </div>
    </section>
  )
}
