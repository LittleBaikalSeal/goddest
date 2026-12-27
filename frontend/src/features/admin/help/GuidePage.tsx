import { useState } from 'react'
import { matchesSearch, searchTerms, searchText } from '../../../../../shared/search.mjs'
import { topics, type Page, type Topic } from './topics'

const files = import.meta.glob<string>(['./pages/*.md', '!./pages/history.md'], { eager: true, query: '?raw', import: 'default' })
const order = (Object.keys(topics) as Topic[]).filter(id => id !== 'history')
function chapter(id: Topic, text: string) {
  const [intro, ...parts] = text.trim().split(/^## /m)
  const sections = parts.map(part => {
    const [title, ...lines] = part.trim().split('\n')
    const paragraphs = lines.join('\n').trim().split(/\n\n+/)
    const content = paragraphs.join(' ').replaceAll('**', '').replace(/\[([^\]]+)\]\(\w+\.md\)/g, '$1')
      .replace(/^(?:\d+\.|-|>) /gm, '').replaceAll('\n', ' ')
    return { title, paragraphs, content }
  })
  return { id, intro: intro.trim(), sections }
}
const common = order.map(id => chapter(id, files['./pages/' + id + '.md']))

type Navigate = (next: Page, query?: string) => void

// Only render the Markdown used in the guide. Raw HTML and external URLs stay text.
function inline(text: string, navigate: Navigate) {
  return text.split(/(\*\*[^*]+\*\*|\[[^\]]+\]\([a-zA-Z]+\.md\))/g).map((part, i) => {
    if (i % 2 === 0) return part
    if (part.startsWith('**')) return <strong key={i}>{part.slice(2, -2)}</strong>
    const [label, target] = part.slice(1, -4).split('](')
    const id = order.find(key => key === target)
    return id ? <button type="button" key={i} className="admin-guide-link" onClick={() => navigate({ id })}>{label}</button> : part
  })
}

function Paragraph({ text, navigate }: { text: string; navigate: Navigate }) {
  if (text.startsWith('> ')) return <aside>{inline(text.slice(2), navigate)}</aside>
  const ordered = /^\d+\. /.test(text)
  if (ordered || text.startsWith('- ')) {
    const List = ordered ? 'ol' : 'ul'
    return <List>{text.split('\n').map((line, i) =>
      <li key={i}>{inline(line.replace(/^(?:\d+\.|-) /, ''), navigate)}</li>)}</List>
  }
  return <p>{inline(text, navigate)}</p>
}

function Contents({ initial, navigate, chapters }: { chapters: typeof common; initial?: string; navigate: Navigate }) {
  const [query, setQuery] = useState(initial ?? '')
  const terms = searchTerms(query)
  const results = chapters.flatMap(chapter => {
    const { id, intro, sections } = chapter
    const heading = searchText(topics[id], intro)
    if (matchesSearch(heading, terms)) return [{ id, description: intro, section: 0 }]
    return sections.flatMap(({ title, content }, section) => {
      if (!matchesSearch(searchText(heading, title, content), terms)) return []
      const start = Math.max(0, searchText(content).indexOf(terms[0]) - 32)
      const excerpt = (start ? '…' : '') + content.slice(start, start + 110) + (content.length > start + 110 ? '…' : '')
      return [{ id, description: title + ' · ' + excerpt, section }]
    })
  })

  return <>
    <input type="search" className="work-input w-full" aria-label="Поиск по инструкции"
      placeholder="Например, обложка видео" maxLength={120} value={query} onChange={e => setQuery(e.target.value)} />
    <h2 className="admin-muted text-sm" role="status">{terms.length ? 'Найдено · ' + results.length : 'Оглавление'}</h2>
    {!results.length && <p>Попробуйте другое слово или его начало, например «фото».</p>}
    <nav aria-label="Разделы инструкции" className="grid gap-2">
      {results.map(({ id, description, section }) =>
        <button type="button" key={id + section}
          className="admin-section admin-item flex items-center justify-between gap-3 text-left"
          onClick={() => navigate({ id, expanded: [section] }, query)}>
          <span className="min-w-0">
            <span className="block font-medium">{topics[id]}</span>
            <span className="admin-muted mt-1 block text-sm">{description}</span>
          </span>
          <span aria-hidden="true">→</span>
        </button>)}
    </nav>
  </>
}

export function GuidePage({ page, navigate, historyText }: { page: Page; navigate: Navigate; historyText: string }) {
  const chapters = historyText ? [...common, chapter('history', historyText)] : common
  const order = chapters.map(item => item.id)
  if (page.id === 'index') return <Contents initial={page.query} navigate={navigate} chapters={chapters} />
  const index = order.indexOf(page.id)
  if (index < 0) return null
  const { intro, sections } = chapters[index]
  return <>
    <p className="admin-muted">{intro}</p>
    {sections.map(({ title, paragraphs }, i) => <details className="admin-fold" key={title}
      open={page.expanded ? page.expanded.includes(i) : i === 0}>
      <summary>{title}</summary>
      <div>{paragraphs.map((text, n) => <Paragraph key={n} text={text} navigate={navigate} />)}</div>
    </details>)}
    <nav className="flex flex-wrap justify-between gap-2" aria-label="Соседние инструкции">
      {index > 0 && <button className="work-button" type="button" onClick={() => navigate({ id: order[index - 1] })}>
        ← {topics[order[index - 1]]}
      </button>}
      {index + 1 < order.length && <button className="work-button" type="button" onClick={() => navigate({ id: order[index + 1] })}>
        {topics[order[index + 1]]} →
      </button>}
    </nav>
  </>
}
