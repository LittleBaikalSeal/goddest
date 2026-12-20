import { useState } from 'react'
import { useDesktop } from '../../shared/hooks/useDesktop'
import { CatalogueIntro } from '../../shared/ui/PageHeading'
import { Pagination } from '../../shared/ui/Pagination'
import { CatalogueMessage, CatalogueToolbar } from '../../shared/ui/CatalogueToolbar'
import { CategoryFilters } from '../../shared/ui/CategoryFilters'
import { MobileCarousel } from '../../shared/ui/MobileCarousel'
import { BlurLayers } from '../../shared/ui/BlurLayers'
import { PinnedArticle } from './components/Articles'
import { useArticles, type Article, type Card } from './api'
import dateIcon from '../../shared/assets/available.svg'
import arrow from '../../shared/assets/booking-arrow.svg'
import left from './assets/ribbon-left.svg'
import right from './assets/ribbon-desktop.webp'
import './ArticlePages.css'

const description = 'Актуальные события нашей клиники'
const articlePageSize = 4
const sortLabels: Record<string, string> = { newest: 'Сначала новые', oldest: 'Сначала старые' }

function Published({ date, today }: { date: string; today?: string }) {
  const formatted = date.split('-').reverse().join('.')
  return <time dateTime={date} className="publication-date flex items-center rounded-full">
    <img src={dateIcon} alt="" />{formatted === today ? 'Сегодня' : formatted}
  </time>
}

function PublicationLink({ item, mobile = false, today }: { item: Card; mobile?: boolean; today?: string }) {
  return <a href={`/articles/${item.slug}`} draggable={mobile ? false : undefined}
    className={mobile ? 'article-card' : 'publication relative isolate flex min-w-0 flex-col items-start justify-between overflow-hidden'}
    data-pinned={(mobile && item.pinned) || undefined} data-active={mobile || undefined}>
    <img className={mobile ? 'article-photo' : 'absolute -z-10 max-w-none'} src={item.image} alt="" loading="lazy" />
    {!mobile && <div className="publication-fade" aria-hidden="true"><BlurLayers /></div>}
    <Published date={item.published} today={today} />
    <div className="article-card-copy">
      <h3>{item.title}</h3>
      <p>{item.description}</p>
    </div>
  </a>
}

export function ArticleList() {
  const desktop = useDesktop()
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState('newest')
  const [page, setPage] = useState(1)
  const params = new URLSearchParams({ q: query.trim(), sort })
  if (desktop) {
    params.set('page', String(page))
    params.set('pageSize', String(articlePageSize))
  }
  const { feed, error } = useArticles('?' + params, query.trim() ? 200 : 0)
  const items = feed?.items ?? []
  const visible = desktop && !query.trim() ? items.filter(item => !item.pinned) : items
  const today = new Date().toLocaleDateString('ru-RU')
  const pageCount = Math.max(1, Math.ceil((feed?.total ?? 0) / articlePageSize))

  function changeSort(value: string) {
    setSort(value)
    setPage(1)
  }

  return <>
    <CatalogueIntro spacious={!desktop} title="Новости" subtitle="Статьи" description={description} />
    {feed?.pinned && <div className="article-banner article-banner--list articles overflow-hidden">
      <div className="articles-body"><PinnedArticle key={feed.pinned.id} first={feed.pinned} /></div>
    </div>}
    <section className="article-list catalogue-content uppercase" aria-label="Статьи">
      <CatalogueToolbar wideSearch={desktop} query={query} onChange={value => { setQuery(value); setPage(1) }} label="Поиск статей">
        {desktop ? <label className="catalogue-select article-sort">Сортировка
            <select data-muted value={sort} onChange={event => changeSort(event.target.value)}>
              {Object.entries(sortLabels).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
            </select>
        </label> : <CategoryFilters label="Сортировка" categories={Object.keys(sortLabels)}
          active={sort} getLabel={id => sortLabels[id]} onChange={changeSort} />}
      </CatalogueToolbar>
      {desktop ? <div className="grid gap-3 grid-cols-2">
        {visible.map(item => <PublicationLink key={item.id} item={item} today={today} />)}
      </div> : <MobileCarousel key={params.toString()} items={visible} paginationLabel="Страницы статей">
        {item => <PublicationLink item={item} mobile today={today} />}
      </MobileCarousel>}
      {!visible.length && (!feed?.pinned || query.trim()) && <CatalogueMessage>
        {error ? 'Не удалось загрузить публикации.' : !feed ? 'Загрузка…' : query.trim() ? 'Статьи не найдены.' : 'Публикаций пока нет.'}
      </CatalogueMessage>}
      {desktop && <Pagination label="Страницы статей"
        page={page} pageCount={pageCount} onChange={setPage} />}
    </section>
  </>
}

export function ArticleDetail({ article }: { article: Article }) {
  const desktop = useDesktop()
  const { author, sections, next } = article
  return <>
    <CatalogueIntro spacious={!desktop} title="Новость" subtitle="Инфо"
      description={desktop ? description : 'Современные решения для вашей красоты'} />
    <article className="article-banner articles overflow-hidden uppercase">
      <div className="articles-body">
        <header className="article-pinned publication-cover">
          <div className="article-pinned-art">
            {desktop && <>
              <img className="article-pinned-ribbon article-pinned-ribbon--left" src={left} alt="" />
              <img className="article-pinned-ribbon article-pinned-ribbon--right" src={right} alt="" />
            </>}
            <img className="publication-image" data-pinned={article.pinned} data-card={article.cover === article.image} src={article.cover} alt="" />
          </div>
          <div className="article-pinned-fade" aria-hidden="true">{!desktop && <BlurLayers />}</div>
          <div className="article-pinned-layout">
            <Published date={article.published} />
            <div className="article-pinned-side">
              <h2>{article.title}</h2>
              {!desktop && <p className="publication-description">{article.description}</p>}
              {author && <div className="publication-author flex items-center rounded-full">
                {author.portrait && <img className="rounded-full object-cover" src={author.portrait} alt="" />}
                <div><small>Автор статьи</small><p>{author.name}</p><small>{author.specialty}</small></div>
              </div>}
            </div>
          </div>
        </header>
      </div>
      <nav className="publication-row" aria-label="Содержание">
        <h2>Содержание</h2>
        <ol>{sections.map((section, index) => <li key={index}>
          <a className="flex items-center gap-3 py-4 hover:underline" href={`#section-${index + 1}`}>
            <strong>{String(index + 1).padStart(2, '0')}</strong>
            <span className="flex-1 opacity-60">{section.title}</span><img src={arrow} alt="" />
          </a>
        </li>)}</ol>
      </nav>
      {sections.map((section, index) => <section key={index} id={`section-${index + 1}`} className="publication-row wrap-anywhere">
        <h2>{section.title}</h2>
        <div className="grid min-w-0 content-start gap-6">
          {section.blocks.map((block, i) => {
            if (block.kind === 'text') return <p key={i} className="whitespace-pre-line">{block.text}</p>
            if (block.kind === 'note') return <aside key={i}><h3>{block.heading}</h3><p className="whitespace-pre-line">{block.text}</p></aside>
            return <div key={i} className="publication-table overflow-x-auto rounded-xl">
              <table className="w-full text-left">
                <thead><tr>{block.columns.map((column, col) => <th key={col} scope="col">{column}</th>)}</tr></thead>
                <tbody>{block.rows.map((row, r) => <tr key={r}>{row.map((cell, j) => <td key={j}>{cell}</td>)}</tr>)}</tbody>
              </table>
            </div>
          })}
          {index === sections.length - 1 && next &&
            <a className="flex items-center justify-between gap-3 hover:underline" href={`/articles/${next.slug}`}>
              {next.title}<img src={arrow} alt="" />
            </a>}
        </div>
      </section>)}
    </article>
  </>
}
