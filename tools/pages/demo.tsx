import type { ComponentProps } from 'react'
import { matchesSearch, searchTerms, searchText } from '../shared/search.mjs'
import type { Article, Card } from './src/features/articles/api'

const base = import.meta.env.BASE_URL

function pageHref(href: string) {
  if (href?.startsWith('/') && !href.startsWith('//') && !href.startsWith(base)) {
    const [path] = href.split(/[?#]/)
    return base + path.slice(1).replace(/([^/])$/, '$1/') + href.slice(path.length)
  }
  return href
}

export function DemoLink({ href, ...props }: ComponentProps<'a'>) {
  return <a {...props} href={href && pageHref(href)} />
}

export function navigate(href: string) {
  window.location.assign(pageHref(href))
}

// A Pages directory and its explicit index document are the same public route.
const pathname = window.location.pathname
export const pagePath = pathname.startsWith(base)
  ? pathname.slice(base.length - 1).replace(/\/(?:index\.html)?$/, '') || '/'
  : pathname

type Snapshot = Record<string, unknown> & {
  articles: { items: Card[]; pinned: Card | null }
  [path: `articles/${string}`]: Article
}

function articleFeed(data: Snapshot, params: URLSearchParams) {
  const terms = searchTerms(params.get('q') ?? '')
  const page = Number(params.get('page'))
  const size = Number(params.get('pageSize') ?? 4)
  const items = data.articles.items.filter(item => {
    if (!terms.length) return !page || !item.pinned
    const { sections } = data[`articles/${item.slug}`]
    // Match the strings in article_blocks, excluding JSON keys and block kinds.
    const fields = sections.flatMap(section => [
      section.title,
      ...section.blocks.flatMap(block => {
        if (block.kind === 'table') return [...block.columns, ...block.rows.flat()]
        return block.kind === 'note' ? [block.heading, block.text] : [block.text]
      }),
    ])
    return matchesSearch(searchText(item.title, item.description, ...fields), terms)
  })
  if (params.get('sort') === 'oldest') items.reverse()
  return { ...data.articles, total: items.length, items: page ? items.slice((page - 1) * size, page * size) : items }
}

let snapshot: Promise<Snapshot> | undefined

export async function demoFetch(path: string, options: RequestInit = {}) {
  if (!path.startsWith('/api/v1/') || (options.method && options.method !== 'GET')) {
    return new Response(null, { status: 405 })
  }
  const version = document.documentElement.dataset.snapshot
  snapshot ??= fetch(base + 'data.json?v=' + version).then(response => {
    if (!response.ok) throw new Error('Не удалось загрузить данные демоверсии')
    return response.json() as Promise<Snapshot>
  }).catch(error => {
    snapshot = undefined
    throw error
  })
  const data = await snapshot
  options.signal?.throwIfAborted()
  const key = path.slice('/api/v1/'.length)
  if (key.startsWith('articles?')) return Response.json(articleFeed(data, new URLSearchParams(key.split('?')[1])))
  return Object.hasOwn(data, key) ? Response.json(data[key]) : new Response(null, { status: 404 })
}
