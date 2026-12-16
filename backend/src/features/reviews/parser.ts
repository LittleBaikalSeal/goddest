import { createHash } from 'node:crypto'
import { load } from 'cheerio'
import type { ParsedReview, ReviewProvider } from '../../../../shared/reviews.js'

export function sourceLocation(input: unknown): { provider: ReviewProvider; url: string; externalId: string } {
  const url = typeof input === 'string' && input.length <= 2048 ? URL.parse(input) : null
  if (!url || url.protocol !== 'https:' || url.username || url.password || url.port) throw new Error('Укажите HTTPS-ссылку на карточку Яндекс Карт или 2ГИС.')
  const yandex = ['yandex.ru', 'yandex.com'].includes(url.hostname) && url.pathname.match(/^\/maps\/org\/(?:[^/]+\/)?(\d{5,20})(?:\/|$)/)
  if (yandex) return { provider: 'yandex', externalId: yandex[1], url: `https://yandex.ru/maps/org/${yandex[1]}/reviews/` }
  const gis = url.hostname === '2gis.ru' && url.pathname.match(/^\/([a-z_-]+)\/firm\/(\d{5,20})(?:\/|$)/)
  if (gis) return { provider: '2gis', externalId: gis[2], url: `https://2gis.ru/${gis[1]}/firm/${gis[2]}/tab/reviews` }
  throw new Error('Нужна ссылка на конкретную организацию, а не поиск или точка на карте.')
}

const clean = (value: unknown) => typeof value === 'string' ? value.trim() : ''
const object = (value: unknown): Record<string, unknown> => value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {}
export function safeImage(value: unknown) {
  const url = typeof value === 'string' && value.length < 2048 ? URL.parse(value) : null
  return url?.protocol === 'https:' && !url.username && !url.password ? url.href : undefined
}

export function parseReviews(html: string, provider: ReviewProvider): ParsedReview[] {
  if (html.length > 20_000_000) throw new Error('Слишком большая страница отзывов.')
  const $ = load(html)
  const result = new Map<string, ParsedReview>()
  function add(value: Record<string, unknown>) {
    const user = object(value.author ?? value.user)
    const author = clean(user.name) || clean(value.author)
    const text = clean(value.reviewBody ?? value.text)
    const rating = Number(object(value.reviewRating).ratingValue ?? value.rating)
    const date = clean(value.datePublished ?? value.date_created ?? value.date ?? value.updatedTime)
    if (!author || author.length > 200 || !text || text.length > 20000 || !date || date.length > 100 || !Number.isInteger(rating) || rating < 1 || rating > 5) return
    // Without a service ID, author + date identifies edits without using the mutable review text.
    const externalId = clean(value.identifier ?? value.reviewId ?? value.id) || createHash('sha256').update(author + '\n' + date).digest('hex')
    if (externalId.length > 200) return
    result.set(externalId, { externalId, author, text, rating, date, avatar: safeImage(user.image ?? user.photo ?? value.avatar) })
  }
  const visit = (value: unknown, depth = 0) => {
    if (depth > 35 || !value || typeof value !== 'object') return
    if (Array.isArray(value)) { value.forEach(item => visit(item, depth + 1)); return }
    const record = value as Record<string, unknown>
    if (record['@type'] === 'Review' || ((record.reviewRating || record.rating) && (record.reviewBody || record.text) && (record.author || record.user))) add(record)
    Object.values(record).forEach(item => visit(item, depth + 1))
  }
  $('script[type="application/ld+json"], script[type="application/json"], script#__NEXT_DATA__').each((_, script) => {
    try { visit(JSON.parse($(script).text())) } catch { /* Other scripts are not review data. */ }
  })
  if (!result.size) $('[itemprop="review"], .business-review-view').each((_, node) => {
    const item = $(node)
    const read = (selector: string) => {
      const field = item.find(selector).first()
      return field.attr('content') || field.attr('datetime') || field.text()
    }
    const stars = item.find('.business-rating-badge-view__star._full').length
    add({ id: item.attr('data-review-id') || item.attr('id'), author: read('[itemprop="author"] [itemprop="name"], [itemprop="author"], .business-review-view__author-name'),
      reviewBody: read('[itemprop="reviewBody"], .business-review-view__body-text'), rating: read('[itemprop="ratingValue"]') || stars,
      datePublished: read('[itemprop="datePublished"], .business-review-view__date'), avatar: item.find('[itemprop="image"], .user-icon-view__icon').attr('src') })
  })
  if (!result.size && provider === '2gis') {
    // Selectors verified against the public 2GIS review cards; fail visibly if the layout changes.
    $('._1rowqpjv').each((_, node) => {
      const item = $(node)
      add({ author: item.find('._19h0cqe').first().text(), text: item.find('._83kmcy').first().text().replace(/Читать целиком\s*$/, '').trim(),
        rating: item.find('._hf8ayi ._1fkin5c > span').length, date: item.find('._10c0hgu').first().text(), avatar: item.find('._1qj0i9o img').first().attr('src') })
    })
  }
  if (!result.size) {
    if ($('form[action*="captcha"], input[name="rep"]').length || /captcha|капч|подтвердите.*человек/i.test($('title').text())) throw new Error('Сервис запросил капчу. Импорт остановлен; попробуйте позже.')
    throw new Error('Отзывы не найдены в разметке. Возможно, страница ещё не загрузилась или сервис изменил формат.')
  }
  return [...result.values()].slice(0, 1000)
}
