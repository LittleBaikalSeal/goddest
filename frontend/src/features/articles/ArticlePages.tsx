import { useState } from 'react'
import { useDesktop } from '../../shared/hooks/useDesktop'
import { CatalogueIntro } from '../../shared/ui/PageHeading'
import { CatalogueMessage, CatalogueToolbar } from '../../shared/ui/CatalogueToolbar'
import chevron from '../../shared/assets/chevron-up.svg'
import { PinnedArticle } from './components/Articles'
import { articles, type Article } from './data'
import dateIcon from '../../shared/assets/available.svg'
import arrow from './assets/section.svg'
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
  const term = query.trim().toLocaleLowerCase('ru')
  const results = articles.filter(article => (!article.pinned || term) &&
    [article.title, article.description].some(value => value.toLocaleLowerCase('ru').includes(term)))
  if (desktop || newest) results.sort((a, b) => newest ? b.published.localeCompare(a.published) : a.published.localeCompare(b.published))
  const pageCount = Math.max(1, Math.ceil(results.length / articlePageSize))
  const currentPage = Math.min(page, pageCount)
  const visible = desktop ? results.slice((currentPage - 1) * articlePageSize, currentPage * articlePageSize) : results

  return <>
    <CatalogueIntro title="Новости" subtitle="Статьи" description={description} />
    <div className="article-banner article-banner--list articles overflow-hidden">
      <div className="articles-body"><PinnedArticle /></div>
    </div>
    <section className="article-list detail-inset uppercase" aria-label="Статьи">
      <CatalogueToolbar query={query} onChange={value => { setQuery(value); setPage(1) }} label="Поиск статей">
        {desktop ? <label className="article-sort">Сортировка
          <span>
            <select value={newest ? 'newest' : 'oldest'} onChange={event => { setNewest(event.target.value === 'newest'); setPage(1) }}>
              <option value="newest">Сначала новые</option>
              <option value="oldest">Сначала старые</option>
            </select>
            <img src={chevron} alt="" />
          </span>
        </label> : <div className="grid gap-2">Сортировка
          <button type="button" className="flex items-center justify-between rounded-full border uppercase"
            aria-pressed={newest} onClick={() => setNewest(!newest)}>
            Сначала новые <img src={chevron} className={newest ? 'rotate-180' : ''} alt="" />
          </button>
        </div>}
      </CatalogueToolbar>
      <div className="grid gap-3 grid-cols-2">
        {visible.map(item => <a key={item.id} href={`/articles/${item.id}`}
          className="publication relative isolate flex min-w-0 flex-col items-start justify-between overflow-hidden">
          <img className="absolute -z-10 max-w-none" src={item.image} alt="" loading="lazy" />
          <Published date={item.published} />
          <div className="article-card-copy">
            <h3>{item.title}</h3>
            <p>{item.description}</p>
          </div>
        </a>)}
      </div>
      {!results.length && <CatalogueMessage>Статьи не найдены.</CatalogueMessage>}
      {desktop && pageCount > 1 && <nav className="article-pagination" aria-label="Страницы статей">
        <button type="button" className="article-page-arrow" aria-label="Предыдущая страница"
          disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)}><img src={chevron} alt="" className="-rotate-90" /></button>
        <div>
          {Array.from({ length: pageCount }, (_, index) => {
            const number = index + 1
            return <button key={number} type="button" aria-label={`Страница ${number}`} aria-current={currentPage === number ? 'page' : undefined}
              onClick={() => setPage(number)}>{String(number).padStart(2, '0')}</button>
          })}
        </div>
        <button type="button" className="article-page-arrow" aria-label="Следующая страница"
          disabled={currentPage === pageCount} onClick={() => setPage(currentPage + 1)}><img src={chevron} alt="" className="rotate-90" /></button>
      </nav>}
    </section>
  </>
}

export function ArticleDetail({ article }: { article: Article }) {
  const { author, sections } = article
  const next = articles[(articles.indexOf(article) + 1) % articles.length]
  return <>
    <CatalogueIntro title="Новость" description={description} />
    <article className="article-banner articles overflow-hidden uppercase">
      <div className="articles-body">
        <header className="article-pinned publication-cover">
          <div className="article-pinned-art">
            <img className="article-pinned-ribbon article-pinned-ribbon--left" src={left} alt="" />
            <img className="article-pinned-ribbon article-pinned-ribbon--right" src={right} alt="" />
            <img className="publication-image" src={article.cover} alt="" />
          </div>
          <div className="article-pinned-fade" />
          <div className="article-pinned-layout">
            <Published date={article.published} />
            <div className="article-pinned-side">
              <h2>{article.title}</h2>
              <div className="publication-author flex items-center rounded-full">
                <img className="rounded-full object-cover" src={author.portrait} alt="" />
                <div><small>Автор статьи</small><p>{author.name}</p><small>{author.specialty}</small></div>
              </div>
            </div>
          </div>
        </header>
      </div>
      <nav className="publication-row" aria-label="Содержание">
        <h2>Содержание</h2>
        <ol>{sections.map((section, index) => <li key={section.title}>
          <a className="flex items-center gap-3 py-4 hover:underline" href={`#section-${index + 1}`}>
            <strong>{String(index + 1).padStart(2, '0')}</strong>
            <span className="flex-1 opacity-60">{section.title}</span><img src={arrow} alt="" />
          </a>
        </li>)}</ol>
      </nav>
      {sections.map((section, index) => <section key={section.title} id={`section-${index + 1}`} className="publication-row">
        <h2>{section.title}</h2>
        <div className="grid min-w-0 content-start gap-6">
          {section.blocks.map((block, i) => {
            if (block.kind === 'text') return <p key={i}>{block.text}</p>
            if (block.kind === 'note') return <aside key={i}><h3>{block.heading}</h3><p>{block.text}</p></aside>
            return <div key={i} className="overflow-x-auto rounded-xl">
              <table className="w-full text-left">
                <thead><tr>{block.columns.map(column => <th key={column} scope="col">{column}</th>)}</tr></thead>
                <tbody>{block.rows.map(row => <tr key={row[0]}>{row.map((cell, j) => <td key={j}>{cell}</td>)}</tr>)}</tbody>
              </table>
            </div>
          })}
          {index === sections.length - 1 && next !== article &&
            <a className="flex items-center justify-between gap-3 hover:underline" href={`/articles/${next.id}`}>
              {next.title}<img src={arrow} alt="" />
            </a>}
        </div>
      </section>)}
    </article>
  </>
}
