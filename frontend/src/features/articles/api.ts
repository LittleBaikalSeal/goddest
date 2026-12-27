import { useEffect, useState } from 'react'
import { isRecord, isText } from '../../shared/api/validation'

type Block =
  | { kind: 'text'; text: string }
  | { kind: 'note'; heading: string; text: string }
  | { kind: 'table'; columns: string[]; rows: string[][] }

type MediaBlock = { kind: 'video'; videoId?: string; assetId?: string; vk?: string; coverId?: string | null }
export type Section = { title: string; blocks: (Block | MediaBlock | { kind: 'image'; imageId: string; alt: string })[] }
type PublicSection = { title: string; blocks: (Block | { kind: 'image'; url: string; alt: string } | { kind: 'video'; url: string; cover: string | null })[] }
export type Card = {
  title: string
  description: string
  published: string
  image: string
  cover: string
  id: string
  slug: string
  pinned: boolean
  video: string | null
  preview: string | null
}
export type Article = Card & {
  author: { name: string; specialty: string; portrait: string | null } | null
  sections: PublicSection[]
  next: Pick<Card,'title' | 'slug'> | null
}

type Feed = { items: Card[]; total: number; pinned: Card | null }
type FeedResult = { feed?: Feed; error?: boolean }
const url = '/api/v1/articles'

function isCard(item: unknown): item is Card {
  return isRecord(item) && isText(item.id) && isText(item.slug) && isText(item.title) &&
    isText(item.description) && isText(item.published) && isText(item.image) && isText(item.cover) &&
    typeof item.pinned === 'boolean' && (item.video === null || isText(item.video)) &&
    (item.preview === null || isText(item.preview))
}

async function load(path: string, signal?: AbortSignal) {
  const response = await fetch(url + path, { signal })
  if (response.status === 404) return
  if (!response.ok) throw new Error('Не удалось загрузить публикации.')
  return response.json()
}

export async function getArticle(slug: string): Promise<Article | undefined> {
  const item = await load('/' + encodeURIComponent(slug))
  if (!item) return
  if (!isCard(item) || !('sections' in item) || !Array.isArray(item.sections)) throw new Error('Некорректная публикация.')
  return item as Article
}

export function useArticles(params = '', delay = 0): FeedResult {
  const [result, setResult] = useState<FeedResult & { params: string }>()
  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    function fetchFeed() {
      load(params, signal).then(feed => {
        if (!Array.isArray(feed?.items) || !feed.items.every(isCard) || (feed.pinned && !isCard(feed.pinned)) ||
            !Number.isSafeInteger(feed.total) || feed.total < 0)
          throw new Error('Некорректный список публикаций.')
        if (!signal.aborted) setResult({ params, feed })
      }).catch(() => { if (!signal.aborted) setResult({ params, error: true }) })
    }
    const timer = delay ? window.setTimeout(fetchFeed, delay) : undefined
    if (!delay) fetchFeed()
    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [params, delay])
  // Discard the previous page even if the user goes back before the next request finishes.
  if (result && result.params !== params) {
    setResult(undefined)
    return {}
  }
  return result ?? {}
}
