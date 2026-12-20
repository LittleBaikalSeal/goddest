import assert from 'node:assert/strict'
import test from 'node:test'
import type { Pool } from 'pg'
import { parseReviews, sourceLocation, safeImage } from '../src/features/reviews/parser.js'

test('review parsers validate public source URLs and extract structured and DOM data', () => {
  for (const url of ['http://2gis.ru/a/firm/123456', 'https://2gis.ru.evil.com/a/firm/123456', 'https://user:pass@yandex.ru/maps/org/123456', 'https://yandex.ru:444/maps/org/123456', 'https://127.0.0.1/', 'https://yandex.ru/maps/']) assert.throws(() => sourceLocation(url))
  assert.equal(sourceLocation('https://yandex.ru/maps/org/boginya/131019265778/?foo=bar').url, 'https://yandex.ru/maps/org/131019265778/reviews/')
  assert.equal(sourceLocation('https://2gis.ru/ulyanovsk/firm/70000001089809751').provider, '2gis')
  assert.equal(safeImage('javascript:alert(1)'), undefined)
  const record = { '@type': 'Review', identifier: 'r1', author: { name: 'Анна' }, reviewBody: 'Отличная клиника', reviewRating: { ratingValue: 5 }, datePublished: '2026-11-29' }
  const structured = `<script type="application/ld+json">${JSON.stringify({ reviews: [record] })}</script>`
  assert.equal(parseReviews(structured, 'yandex')[0].externalId, 'r1')
  const yandex = '<div class="business-review-view" data-review-id="ya1"><span itemprop="author">Анна</span><p itemprop="reviewBody">Спасибо!</p><meta itemprop="ratingValue" content="4"><meta itemprop="datePublished" content="2026-11-29"></div>'
  assert.equal(parseReviews(yandex, 'yandex')[0].rating, 4)
  assert.equal(parseReviews(structured + yandex, 'yandex').length, 1, 'structured data takes precedence over duplicate DOM')
  const gis = '<div class="_1rowqpjv"><span class="_19h0cqe">Иван</span><div class="_83kmcy">Спасибо врачу Читать целиком</div><span class="_10c0hgu">29 ноября 2026</span><div class="_hf8ayi"><div class="_1fkin5c"><span></span><span></span><span></span><span></span><span></span></div></div></div>'
  const row = parseReviews(gis, '2gis')[0]
  assert.equal(row.text, 'Спасибо врачу')
  assert.equal(row.rating, 5)
  assert.equal(parseReviews(gis, '2gis')[0].externalId, row.externalId)
  assert.throws(() => parseReviews('<title>Captcha</title>', '2gis'), /капчу/)
  assert.throws(() => parseReviews('<html>Нет отзывов</html>', 'yandex'), /не найдены/)
  assert.throws(() => parseReviews(structured.replace('"ratingValue":5', '"ratingValue":9'), 'yandex'))
})

test('review scheduler is opt-in, cancellable and rejects overflowing intervals', async t => {
  const { startReviewImports } = await import('../src/features/reviews/importer.js')
  const pool = {} as Pool
  const intervals = t.mock.method(globalThis, 'setInterval')
  const clears = t.mock.method(globalThis, 'clearInterval')
  startReviewImports(pool, 0)()
  assert.throws(() => startReviewImports(pool, 720), /REVIEWS_IMPORT_HOURS/)
  assert.equal(intervals.mock.callCount(), 0)
  const stop = startReviewImports(pool, 2)
  await stop()
  assert.equal(intervals.mock.calls[0].arguments[1], 7200000)
  assert.equal(clears.mock.calls[0].arguments[0], intervals.mock.calls[0].result)
})
