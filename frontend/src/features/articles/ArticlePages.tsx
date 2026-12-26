import { useState } from 'react'
import { useDesktop } from '../../shared/hooks/useDesktop'
import { CatalogueIntro } from '../../shared/ui/PageHeading'
import { Pagination } from '../../shared/ui/Pagination'
import { CatalogueMessage, CatalogueToolbar } from '../../shared/ui/CatalogueToolbar'
import { CategoryFilters } from '../../shared/ui/CategoryFilters'
import { PublicationCards, Published } from './components/PublicationCards'
import { VideoPreview } from '../../shared/ui/VideoPreview'
import { VideoDialog } from '../../shared/ui/VideoDialog'
import { croppedPortrait, PinnedArticle } from './components/Articles'
import { useArticles, type Article } from './api'
import arrow from '../../shared/assets/booking-arrow.svg'
import wideCover from './assets/article-cover-desktop.webp'
import acneCover from '../../shared/assets/acne-treatment.webp'
import './ArticlePages.css'

const description = 'Актуальные события нашей клиники'
const articlePageSize = 4
const sortLabels: Record<string, string> = { newest: 'Сначала новые', oldest: 'Сначала старые' }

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
  const pageCount = Math.max(1, Math.ceil((feed?.total ?? 0) / articlePageSize))
  if (desktop && feed && page > pageCount) setPage(pageCount)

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
      <PublicationCards key={params.toString()} desktop={desktop} items={visible} />
      {!visible.length && (!feed?.pinned || query.trim()) && <CatalogueMessage>
        {error ? 'Не удалось загрузить публикации.' : !feed ? 'Загрузка…' : query.trim() ? 'Статьи не найдены.' : 'Публикаций пока нет.'}
      </CatalogueMessage>}
      {desktop && <Pagination label="Страницы статей"
        page={page} pageCount={pageCount} onChange={setPage} />}
    </section>
  </>
}

// Only these imported revisions have matching design exports. An editor's replacement
// must always win, including when the published media URL has the Pages prefix.
const originalCard = '/2d4a2281-a49f-4da6-a2f9-e90bde3c19df/image/1.webp'
const originalAcneCover = '/c4a08794-f5e1-4116-9fd5-2a1e0278197d/image/1.webp'

function PublicationImage({ article, desktop }: { article: Article; desktop: boolean }) {
  const cover = article.cover.endsWith(croppedPortrait) ? article.image : article.cover
  const useWideCrop = desktop && cover === article.image && cover.endsWith(originalCard)
  const artwork = cover.endsWith(originalAcneCover)
  return <div className="publication-art" data-artwork={artwork || undefined}>
    <img className="publication-image" src={artwork ? acneCover : useWideCrop ? wideCover : cover} alt="" />
  </div>
}

export function ArticleDetail({ article, showNext = false }: { article: Article; showNext?: boolean }) {
  const desktop = useDesktop()
  const { author, sections, next, video } = article
  const [playing, setPlaying] = useState(false)
  return <>
    <CatalogueIntro title="Новость" subtitle="Инфо"
      description={desktop ? description : 'Современные решения для вашей красоты'} />
    <article className="article-banner overflow-hidden uppercase">
      <header className="publication-cover">
        <div className="publication-hero">
          <PublicationImage article={article} desktop={desktop} />
          <Published date={article.published} />
          <div className="publication-summary">
            <h2>{article.title}</h2>
            <p>{article.description}</p>
            {video && <button className="publication-play button-feedback button-feedback-dark"
              onClick={() => setPlaying(true)}>Смотреть видео</button>}
            {video && playing && <VideoDialog src={video} title={article.title} onClose={() => setPlaying(false)} />}
          </div>
        </div>
        {author && <div className="publication-author flex items-center rounded-full">
          {author.portrait && <img className="rounded-full object-cover" src={author.portrait} alt="" />}
          <div>
            <small>Автор статьи</small>
            <p>{author.name}</p>
            <small>{author.specialty}</small>
          </div>
        </div>}
      </header>
      <nav className="publication-row" aria-label="Содержание">
        <h2>Содержание</h2>
        <ol>{sections.map((section, index) => <li key={index}>
          <a className="flex items-center gap-3 py-4 hover:underline" href={`#section-${index + 1}`}>
            <strong className="type-button-large">{String(index + 1).padStart(2, '0')}</strong>
            <span className="flex-1 opacity-60">{section.title}</span><img src={arrow} alt="" />
          </a>
        </li>)}</ol>
      </nav>
      {sections.map((section, index) => <section key={index} id={`section-${index + 1}`} className="publication-row wrap-anywhere">
        <h2>{section.title}</h2>
        <div className="grid min-w-0 content-start gap-6">
          {section.blocks.map((block, i) => {
            if (block.kind === 'image') return <img key={i} src={block.url} alt={block.alt} loading="lazy" className="w-full rounded-xl" />
            if (block.kind === 'video') return <VideoPreview key={i} title={section.title}
              src={block.url} cover={block.cover ?? article.image} className="publication-clip" />
            if (block.kind === 'text') return <p key={i} className="whitespace-pre-line">{block.text}</p>
            if (block.kind === 'note') return <aside key={i}><h3>{block.heading}</h3><p className="whitespace-pre-line">{block.text}</p></aside>
            return <div key={i} className="publication-table overflow-x-auto rounded-xl">
              <table className="w-full text-left">
                <thead><tr>{block.columns.map((column, col) => <th key={col} scope="col">{column}</th>)}</tr></thead>
                <tbody>{block.rows.map((row, r) => <tr key={r}>{row.map((cell, j) => <td key={j}>{cell}</td>)}</tr>)}</tbody>
              </table>
            </div>
          })}
          {showNext && index === sections.length - 1 && next &&
            <a className="flex items-center justify-between gap-3 hover:underline" href={`/articles/${next.slug}`}>
              {next.title}<img src={arrow} alt="" />
            </a>}
        </div>
      </section>)}
    </article>
  </>
}
