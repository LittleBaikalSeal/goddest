import assert from 'node:assert/strict'
import { once } from 'node:events'
import { mkdtemp, rm } from 'node:fs/promises'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { defaultContacts } from '../../shared/contacts.mjs'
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

test('imports remain private until approval; edits require fresh approval and stale moderation conflicts', async () => {
  const root = await mkdtemp(join(tmpdir(), 'goddess-reviews-'))
  process.env.STORAGE_DIR = root
  const store = await import('../src/features/reviews/store.js')
  const { createApp } = await import('../src/app.js')
  const server = createApp({ mode: 'development' }).listen(0, '127.0.0.1')
  try {
    await once(server, 'listening')
    const base = 'http://127.0.0.1:' + (server.address() as AddressInfo).port
    const pub = async () => (await fetch(base + '/api/reviews')).json()
    const request = (path: string, method = 'GET', body?: unknown, auth = true) => fetch(base + '/api/admin/reviews' + path, { method, headers: { ...(auth ? { Authorization: 'Dev' } : {}), 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    assert.equal((await request('', 'GET', undefined, false)).status, 401)
    const { importSource } = await import('../src/features/reviews/importer.js')
    const attempts = await Promise.allSettled([importSource('missing-source'), importSource('missing-source')])
    assert.equal(attempts[1].status, 'rejected')
    if (attempts[1].status === 'rejected') assert.equal(attempts[1].reason.status, 409, 'only one import may acquire the lock')
    await assert.rejects(importSource('missing-source'), /не найден/, 'lock is released after failure')
    const sources = await store.listSources()
    assert.equal(sources.length, 6)
    assert.equal(sources.filter(source => source.provider === '2gis').length, 3)
    const source = sources[0]
    const row = { externalId: 'fixture', author: 'Тестовый автор', text: 'Тестовый отзыв', rating: 5, date: '2026-11-29' }
    await Promise.all([store.importReviews(source, [row]), store.importReviews(source, [{ ...row, externalId: 'other' }])])
    assert.equal((await store.listReviews()).length, 2)
    assert.deepEqual(await pub(), [])
    const review = (await store.listReviews()).find(item => item.externalId === row.externalId)!
    assert.equal((await request('/' + review.id, 'PATCH', { status: 'published', revision: 'stale' })).status, 409)
    const approval = await request('/' + review.id, 'PATCH', { status: 'published', revision: review.revision })
    assert.equal(approval.status, 200)
    const approved = await approval.json()
    assert.equal(approved.status, 'published')
    assert.notEqual(approved.revision, review.revision)
    assert.ok(Date.parse(approved.publishedAt))
    const response = await fetch(base + '/api/reviews')
    assert.equal(response.headers.get('cache-control'), 'no-store')
    assert.deepEqual(await response.json(), [{
      ...row, id: review.id, source: source.provider, sourceUrl: source.url,
      contactId: source.contactId, branch: defaultContacts.find(c => c.id === source.contactId)!.address,
      publishedAt: approved.publishedAt,
    }])
    await store.importReviews(source, [row])
    assert.equal((await pub()).length, 1, 'unchanged approval survives reimport')
    await store.importReviews(source, [{ ...row, text: 'Изменённый текст' }])
    assert.deepEqual(await pub(), [], 'edited review is hidden until approval')
    const updated = (await store.listReviews()).find(item => item.id === review.id)!
    assert.equal(updated.status, 'pending')
    await store.moderateReview(updated.id, updated.revision, 'rejected')
    await store.importReviews(source, [{ ...row, text: 'Изменённый текст' }])
    assert.equal((await store.listReviews()).find(item => item.id === review.id)!.status, 'rejected')
    assert.equal((await request('/sources', 'POST', { contactId: 'unknown', url: source.url })).status, 400)
    assert.equal((await request('/sources/' + source.id, 'PATCH', { enabled: false })).status, 200)
    assert.equal((await store.listSources())[0].enabled, false)
  } finally {
    await new Promise<void>(resolve => server.close(() => resolve()))
    await rm(root, { recursive: true, force: true })
  }
})

test('review scheduler is opt-in, cancellable and rejects overflowing intervals', async t => {
  const { startReviewImports } = await import('../src/features/reviews/importer.js')
  const intervals = t.mock.method(globalThis, 'setInterval')
  const clears = t.mock.method(globalThis, 'clearInterval')
  startReviewImports(0)()
  assert.throws(() => startReviewImports(720), /REVIEWS_IMPORT_HOURS/)
  assert.equal(intervals.mock.callCount(), 0)
  const stop = startReviewImports(2)
  await stop()
  assert.equal(intervals.mock.calls[0].arguments[1], 7200000)
  assert.equal(clears.mock.calls[0].arguments[0], intervals.mock.calls[0].result)
})
