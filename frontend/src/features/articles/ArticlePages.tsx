import { useState } from 'react'
import { useDesktop } from '../../shared/hooks/useDesktop'
import { CatalogueIntro } from '../../shared/ui/PageHeading'
import { Pagination } from '../../shared/ui/Pagination'
import { CatalogueMessage, CatalogueToolbar } from '../../shared/ui/CatalogueToolbar'
import chevron from '../../shared/assets/chevron-up.svg'
import { PinnedArticle } from './components/Articles'
import { useArticles, type Article } from './api'
import dateIcon from '../../shared/assets/available.svg'
import arrow from '../../shared/assets/booking-arrow.svg'
import left from './assets/ribbon-left.svg'
import right from './assets/ribbon-desktop.webp'
import './ArticlePages.css'

const description = 'Актуальные события нашей клиники'
const articlePageSize = 4

function Published({ date }: { date: string }) {
  return <time dateTime={date} className="publication-date flex items-center rounded-full">
    <img src={dateIcon} alt="" />{date.split('-').reverse().join('.')}
  </time>
}

export function ArticleList() {
  const desktop = useDesktop()
  const [query, setQuery] = useState('')
  const [newest, setNewest] = useState(true)
  const [page, setPage] = useState(1)
  const params = new URLSearchParams({ q: query.trim(), sort: newest ? 'newest' : 'oldest' })
  if (desktop) {
    params.set('page', String(page))
    params.set('pageSize', String(articlePageSize))
  }
  const { feed, error } = useArticles('?' + params, query.trim() ? 200 : 0)
  const visible = feed?.items.filter(item => !item.pinned || query.trim()) ?? []
  const pageCount = Math.max(1, Math.ceil((feed?.total ?? 0) / articlePageSize))

  return <>
    <CatalogueIntro title="Новости" subtitle="Статьи" description={description} />
    {feed?.pinned && <div className="article-banner article-banner--list articles overflow-hidden">
      <div className="articles-body"><PinnedArticle key={feed.pinned.id} first={feed.pinned} /></div>
    </div>}
    <section className="article-list detail-inset uppercase" aria-label="Статьи">
      <CatalogueToolbar wideSearch query={query} onChange={value => { setQuery(value); setPage(1) }} label="Поиск статей">
        {desktop ? <label className="catalogue-select article-sort">Сортировка
            <select data-muted value={newest ? 'newest' : 'oldest'} onChange={event => { setNewest(event.target.value === 'newest'); setPage(1) }}>
              <option value="newest">Сначала новые</option>
              <option value="oldest">Сначала старые</option>
            </select>
        </label> : <div className="grid gap-2">Сортировка
          <button type="button" className="button-feedback flex items-center justify-between rounded-full border uppercase"
            aria-pressed={newest} onClick={() => setNewest(!newest)}>
            Сначала новые <img src={chevron} className={newest ? 'rotate-180' : ''} alt="" />
          </button>
        </div>}
      </CatalogueToolbar>
      <div className="grid gap-3 grid-cols-2">
        {visible.map(item => <a key={item.id} href={`/articles/${item.slug}`}
          className="publication relative isolate flex min-w-0 flex-col items-start justify-between overflow-hidden">
          <img className="absolute -z-10 max-w-none" src={item.image} alt="" loading="lazy" />
          <Published date={item.published} />
          <div className="article-card-copy">
            <h3>{item.title}</h3>
            <p>{item.description}</p>
          </div>
        </a>)}
      </div>
      {!visible.length && (!feed?.pinned || query.trim()) && <CatalogueMessage>
        {error ? 'Не удалось загрузить публикации.' : !feed ? 'Загрузка…' : query.trim() ? 'Статьи не найдены.' : 'Публикаций пока нет.'}
      </CatalogueMessage>}
      {desktop && <Pagination label="Страницы статей"
        page={page} pageCount={pageCount} onChange={setPage} />}
    </section>
  </>
}

export function ArticleDetail({ article }: { article: Article }) {
  const { author, sections, next } = article
  return <>
    <CatalogueIntro title="Новость" description={description} />
    <article className="article-banner articles overflow-hidden uppercase">
      <div className="articles-body">
        <header className="article-pinned publication-cover">
          <div className="article-pinned-art">
            <img className="article-pinned-ribbon article-pinned-ribbon--left" src={left} alt="" />
            <img className="article-pinned-ribbon article-pinned-ribbon--right" src={right} alt="" />
            <img className="publication-image" data-card={article.cover === article.image} src={article.cover} alt="" />
          </div>
          <div className="article-pinned-fade" />
          <div className="article-pinned-layout">
            <Published date={article.published} />
            <div className="article-pinned-side">
              <h2>{article.title}</h2>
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
            return <div key={i} className="overflow-x-auto rounded-xl">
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
