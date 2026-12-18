import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { mkdir, mkdtemp, readFile, readdir, rm, stat, utimes, writeFile } from 'node:fs/promises'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Readable } from 'node:stream'
import test from 'node:test'
import sharp from 'sharp'

const storage = await mkdtemp(join(tmpdir(), 'goddess-manual-reviews-'))
process.env.STORAGE_DIR = storage
process.env.REVIEW_MAX_PHOTOS = '3'
process.env.REVIEW_VIDEO_BYTES = '1048576'
const { createApp } = await import('../src/app.js')
const { cleanupReviewMedia, stageReviewMedia } = await import('../src/features/reviews/media.js')
const store = await import('../src/features/reviews/store.js')
const auth = { Authorization: 'Dev' }

test('manual reviews: validation, media privacy, order, Range, conflicts, persistence and cleanup', async () => {
  let server = createApp({ mode: 'development' }).listen(0, '127.0.0.1')
  await once(server, 'listening')
  let base = 'http://127.0.0.1:' + (server.address() as AddressInfo).port
  const id = randomUUID()
  const request = (path: string, method = 'GET', body?: unknown, authorized = true) => fetch(base + '/api/admin/reviews' + path, {
    method, headers: { ...(authorized ? auth : {}), 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body),
  })
  const upload = (bytes: Buffer, kind = 'photo', reviewId = id) => fetch(base + `/api/admin/reviews/${reviewId}/media/${kind}`, { method: 'POST', headers: { ...auth, 'Content-Type': 'application/octet-stream' }, body: bytes })
  const pub = () => fetch(base + '/api/reviews').then(response => response.json())
  const image = await sharp({ create: { width: 40, height: 80, channels: 3, background: '#8c9a8c' } }).jpeg().toBuffer()
  const video = await readFile(new URL('./fixtures/review.mp4', import.meta.url))
  const draft = { revision: null, contactId: 'yugo-zapadnaya', rating: 5, text: 'Спасибо!\n<script>alert(1)</script>', photos: [] as string[], video: null as string | null, status: 'pending' }
  try {
    const sources = await store.listSources()
    const legacy = { id: 'legacy-real-review', externalId: 'original', author: 'Исходный автор', text: 'Сохранённый реальный отзыв', rating: 5, date: '2026-01-01', source: sources[0].provider, sourceId: sources[0].id, sourceUrl: sources[0].url, branch: sources[0].branch,
      contentHash: 'original', status: 'pending', revision: randomUUID(), importedAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z' }
    await mkdir(join(storage, 'reviews'), { recursive: true })
    await writeFile(join(storage, 'reviews/reviews.json'), JSON.stringify({ sources, reviews: [legacy] }))
    const migrated = await store.readReviews()
    assert.equal(migrated.schemaVersion, 2)
    assert.equal(migrated.reviews[0].text, legacy.text)
    assert.equal(migrated.reviews[0].contactId, sources[0].contactId)
    assert.equal(migrated.reviews[0].createdAt, legacy.importedAt)
    for (const [path, method, body] of [['', 'GET', undefined], ['/' + id, 'PUT', draft], ['/' + id, 'DELETE', undefined], ['/' + id, 'PATCH', { status: 'published', revision: 'any' }], [`/${id}/media/photo`, 'POST', {}], [`/${id}/media/x`, 'DELETE', undefined], ['/config', 'GET', undefined]] as const) {
      assert.equal((await request(path, method, body, false)).status, 401)
    }
    assert.equal((await request('/' + id, 'PUT', { ...draft, contactId: 'missing' })).status, 400)
    for (const rating of [0, 6, '5', null]) assert.equal((await request('/' + id, 'PUT', { ...draft, rating })).status, 400)
    for (const source of ['unknown', 123, {}]) assert.equal((await request('/' + id, 'PUT', { ...draft, source })).status, 400)
    assert.equal((await request('/' + id, 'PUT', { ...draft, text: '' })).status, 400)
    assert.equal((await request('/' + id, 'PUT', { ...draft, text: 'x'.repeat(10001) })).status, 400)
    assert.equal((await upload(Buffer.from('<svg onload="alert(1)"/>'))).status, 415)
    assert.equal((await upload(Buffer.from('not a video'), 'video')).status, 415)
    assert.equal((await upload(video.subarray(0, 20), 'video')).status, 415)
    assert.equal((await upload(Buffer.alloc(1048577), 'video')).status, 413)
    assert.equal((await upload(image, 'photo', 'invalid')).status, 404)
    const photo = await (await upload(image)).json()
    const other = await (await upload(image)).json()
    const third = await (await upload(image)).json()
    const videoResponse = await upload(video, 'video')
    assert.equal(videoResponse.status, 201)
    const clip = await videoResponse.json()
    assert.equal(clip.width, 32)
    assert.equal(clip.height, 48)
    assert.equal((await request(`/${id}/media/${clip.id}/access`, 'POST', undefined, false)).status, 401)
    const access = await request(`/${id}/media/${clip.id}/access`, 'POST')
    assert.equal(access.status, 200)
    const grant = await access.json()
    assert.match(grant.url, /previewAccess=[0-9a-f]{64}$/)
    const token = new URL(grant.url, base).search
    const privateRange = await fetch(base + grant.url, { headers: { Range: 'bytes=0-31' } })
    assert.equal(privateRange.status, 206)
    assert.equal(privateRange.headers.get('referrer-policy'), 'no-referrer')
    assert.equal((await fetch(base + '/api/admin/reviews' + token)).status, 401)
    assert.equal((await fetch(base + `/api/admin/reviews/${id}/media/${photo.id}` + token)).status, 401)
    assert.equal((await fetch(base + grant.url, { method: 'DELETE' })).status, 401)
    const now = Date.now
    try {
      Date.now = () => now() + 16 * 60 * 1000
      assert.equal((await fetch(base + grant.url)).status, 401)
    } finally { Date.now = now }
    assert.equal((await fetch(base + photo.url)).status, 404)
    assert.equal((await request(`/${id}/media/${photo.id}`, 'GET', undefined, false)).status, 401)
    assert.equal((await request('/' + id, 'PUT', { ...draft, photos: [photo.id, photo.id] })).status, 400)
    assert.equal((await request('/' + id, 'PUT', { ...draft, photos: [photo.id, other.id, third.id, randomUUID()] })).status, 400)
    assert.equal((await request('/' + id, 'PUT', { ...draft, photos: [clip.id] })).status, 400)
    assert.equal((await request('/' + id, 'PUT', { ...draft, video: photo.id })).status, 400)
    assert.equal((await request('/' + randomUUID(), 'PUT', { ...draft, photos: [photo.id] })).status, 404, 'assets cannot cross reviews or entities')
    const response = await request('/' + id, 'PUT', { ...draft, photos: [other.id, photo.id], video: clip.id })
    assert.equal(response.status, 200)
    let saved = await response.json()
    assert.equal(saved.source, 'manual')
    assert.equal(saved.text, draft.text, 'text is preserved; React renders it as text')
    assert.deepEqual(saved.photos.map((item: { id: string }) => item.id), [other.id, photo.id])
    assert.deepEqual(await pub(), [])
    const attributed = await request('/' + id, 'PUT', { ...draft, revision: saved.revision, source: 'yandex', rating: 4.5, photos: [other.id, photo.id], video: clip.id })
    assert.equal(attributed.status, 200)
    saved = await attributed.json()
    assert.equal(saved.sourceId, 'manual', 'manual editing and media remain independent of attribution')
    assert.equal(saved.source, 'yandex')
    assert.equal(saved.rating, 4.5)
    const extra = await upload(image)
    assert.equal(extra.status, 201, 'attributed manual reviews remain editable with media')
    await assert.rejects(() => store.saveManualReview(id, { ...draft, revision: saved.revision, rating: NaN }), /оценку/)
    await assert.rejects(() => store.saveManualReview(id, { ...draft, revision: saved.revision, rating: Infinity }), /оценку/)
    assert.equal((await request(`/${id}/media/${photo.id}`, 'DELETE')).status, 409)
    assert.equal((await request('/' + id, 'PATCH', { status: 'published', revision: 'stale' })).status, 409)
    const publishing = () => request('/' + id, 'PATCH', { status: 'published', revision: saved.revision })
    const writes = await Promise.all([publishing(), publishing()])
    assert.deepEqual(writes.map(item => item.status).sort(), [200, 409])
    saved = await writes.find(item => item.status === 200)!.json()
    let [published] = await pub()
    assert.equal(published.id, id)
    for (const field of ['revision', 'contentHash', 'status', 'sourceId']) assert.equal(field in published, false)
    const ranged = await fetch(base + clip.url, { headers: { Range: 'bytes=0-31' } })
    assert.equal(ranged.status, 206)
    assert.equal(ranged.headers.get('content-range'), `bytes 0-31/${video.length}`)
    assert.equal(ranged.headers.get('content-type'), 'video/mp4')
    assert.deepEqual(Buffer.from(await ranged.arrayBuffer()), video.subarray(0, 32))
    const invalidRange = await fetch(base + clip.url, { headers: { Range: `bytes=${video.length + 100}-` } })
    assert.equal(invalidRange.status, 416)
    assert.equal((await fetch(base + photo.url)).headers.get('x-content-type-options'), 'nosniff')
    await new Promise<void>(resolve => server.close(() => resolve()))
    server = createApp({ mode: 'development' }).listen(0, '127.0.0.1')
    await once(server, 'listening')
    base = 'http://127.0.0.1:' + (server.address() as AddressInfo).port
    ;[published] = await pub()
    assert.equal(published.id, id)
    assert.equal(published.source, 'yandex')
    assert.equal(published.rating, 4.5)
    const disk = JSON.parse(await readFile(join(storage, 'reviews/reviews.json'), 'utf8'))
    assert.equal(disk.reviews.find((item: { id: string }) => item.id === id).publishedAt, saved.publishedAt)
    assert.equal(disk.schemaVersion, 2)
    assert.equal(disk.reviews.find((item: { id: string }) => item.id === legacy.id).text, legacy.text)
    const hidden = await request('/' + id, 'PATCH', { status: 'pending', revision: saved.revision })
    saved = await hidden.json()
    assert.deepEqual(await pub(), [])
    assert.equal((await fetch(base + clip.url)).status, 404)
    // All supported combinations, including media-only reviews, use the same validated save.
    for (const [text, photos, videoId] of [['Текст', [], null], ['Текст', [photo.id], null], ['Текст', [], clip.id], ['Текст', [photo.id], clip.id], ['', [photo.id], null], ['', [], clip.id]] as const) {
      const recordId = randomUUID()
      // Use this record's own staged assets, never borrow another review's files.
      const ownPhoto = photos.length ? await (await upload(image, 'photo', recordId)).json() : undefined
      const ownVideo = videoId ? await (await upload(video, 'video', recordId)).json() : undefined
      const own = await request('/' + recordId, 'PUT', { ...draft, source: '2gis', rating: 3.7, text, photos: ownPhoto ? [ownPhoto.id] : [], video: ownVideo?.id ?? null })
      assert.equal(own.status, 200)
      const ownRecord = await own.json()
      assert.equal(ownRecord.source, '2gis')
      assert.equal(ownRecord.rating, 3.7)
    }
    assert.equal((await request(`/${id}/media/${third.id}`, 'DELETE')).status, 204)
    await assert.rejects(stat(join(storage, 'reviews/media', id, third.id)), { code: 'ENOENT' })
    // Detached uploads survive a brief editor session, but not the cleanup grace period.
    const orphan = await (await upload(image)).json()
    const orphanPath = join(storage, 'reviews/media', id, orphan.id)
    const age = (hours: number) => new Date(Date.now() - hours * 3600000)
    await utimes(orphanPath, age(11), age(11))
    await cleanupReviewMedia()
    assert.ok(await stat(orphanPath))
    await utimes(orphanPath, age(13), age(13))
    await utimes(join(storage, 'reviews/media', id, photo.id), age(13), age(13))
    await cleanupReviewMedia()
    await assert.rejects(stat(orphanPath), { code: 'ENOENT' })
    assert.ok(await stat(join(storage, 'reviews/media', id, photo.id)), 'referenced files survive cleanup')
    const broken = new Readable({ read() { this.push(Buffer.from('partial')); this.destroy(new Error('interrupted')) } })
    await assert.rejects(stageReviewMedia(randomUUID(), 'video', broken))
    assert.deepEqual(await readdir(join(storage, 'reviews/uploads')), [])
    assert.equal((await request('/' + id, 'DELETE')).status, 409)
    const removed = await fetch(base + '/api/admin/reviews/' + id, { method: 'DELETE', headers: { ...auth, 'If-Match': saved.revision } })
    assert.equal(removed.status, 204)
    await assert.rejects(stat(join(storage, 'reviews/media', id, photo.id)), { code: 'ENOENT' })
    assert.equal((await store.listReviews()).some(review => review.id === id), false)
  } finally {
    await new Promise<void>(resolve => server.close(() => resolve()))
    await rm(storage, { recursive: true, force: true })
  }
})
