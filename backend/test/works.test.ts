import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { mkdir, mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import sharp from 'sharp'
import { constrainTransform, defaultTransform, fillsFrame, frameHeight, imagePlacement } from '../../shared/work-frame.mjs'

const storage = await mkdtemp(join(tmpdir(), 'goddess-works-test-'))
process.env.STORAGE_DIR = storage
const { createApp } = await import('../src/app.js')
const admin = { Authorization: 'Dev' }

async function server() {
  const instance = createApp({ mode: 'development' }).listen(0, '127.0.0.1')
  await once(instance, 'listening')
  return {
    url: 'http://127.0.0.1:' + (instance.address() as AddressInfo).port,
    async stop() { await new Promise<void>((resolve, reject) => {
      instance.close((error) => error ? reject(error) : resolve())
    }) },
  }
}

test('rotated and dragged photos cover all four corners without changing their aspect ratio', () => {
  for (const image of [{ width: 1400, height: 500 }, { width: 900, height: 1800 }]) {
    for (const rotation of [-179, -90, -37, 0, 29, 90, 179]) {
      const proposed = { scale: 1, rotation, offsetX: .8, offsetY: -.6 }
      assert.equal(fillsFrame(image, proposed), false)
      const fixed = constrainTransform(image, proposed)
      assert.equal(fillsFrame(image, fixed), true)
      const placement = imagePlacement(image, fixed)
      const width = placement.width
      const height = placement.height * frameHeight
      assert.ok(Math.abs(width / height - image.width / image.height) < 1e-8)
      const a = -rotation * Math.PI / 180
      for (const x of [-.5, .5]) for (const y of [-frameHeight / 2, frameHeight / 2]) {
        const px = x - fixed.offsetX
        const py = y - fixed.offsetY
        assert.ok(Math.abs(px * Math.cos(a) - py * Math.sin(a)) <= width / 2 + 1e-8)
        assert.ok(Math.abs(px * Math.sin(a) + py * Math.cos(a)) <= height / 2 + 1e-8)
      }
    }
  }
})

test('work uploads, draft, publication, revision conflicts, restart and deletion', async () => {
  const id = randomUUID()
  const legacy = randomUUID()
  const image = await sharp({ create: { width: 500, height: 1000, channels: 3, background: '#a18474' } })
    .jpeg().withMetadata({ orientation: 6 }).toBuffer()
  const legacyDirectory = join(storage, 'works', legacy)
  await mkdir(legacyDirectory, { recursive: true })
  await writeFile(join(legacyDirectory, 'before.jpg'), image)
  await writeFile(join(legacyDirectory, 'after.jpg'), image)
  await writeFile(join(legacyDirectory, 'metadata.json'), JSON.stringify({
    id: legacy, status: 'draft', category: 'lips', createdAt: '2026-01-01T10:00:00.000Z',
    images: { before: { filename: 'before.jpg' }, after: { filename: 'after.jpg' } },
  }))

  let app = await server()
  const path = '/api/admin/works/' + id
  function upload(bytes: Buffer) {
    return fetch(app.url + path + '/media', { method: 'POST', headers: admin, body: bytes })
  }
  function save(draft: unknown) {
    return fetch(app.url + path, { method: 'PUT', headers: { ...admin, 'Content-Type': 'application/json' }, body: JSON.stringify(draft) })
  }
  function listPublic() { return fetch(app.url + '/api/works').then((r) => r.json()) }

  try {
    assert.equal((await fetch(app.url + path + '/media', { method: 'POST', body: image })).status, 401)
    const old = await fetch(app.url + '/api/admin/works', { headers: admin }).then((res) => res.json())
    assert.equal(old[0].id, legacy)
    assert.equal(old[0].status, 'draft')
    assert.equal(old[0].category, 'Губы')
    assert.equal((await stat(join(legacyDirectory, 'before.jpg'))).nlink, 2)

    assert.equal((await upload(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'))).status, 415)
    assert.equal((await upload(Buffer.alloc(15 * 1024 * 1024 + 1))).status, 413)
    const beforeUpload = await upload(image)
    assert.equal(beforeUpload.status, 201)
    const before = await beforeUpload.json()
    assert.equal(before.width, 1000)
    assert.equal(before.height, 500)
    const after = await upload(image).then((response) => response.json())
    assert.notEqual(before.id, after.id)
    assert.equal((await fetch(app.url + path + '/media/' + before.id + '/original')).status, 401)
    const original = await fetch(app.url + path + '/media/' + before.id + '/original', { headers: admin })
    assert.deepEqual(Buffer.from(await original.arrayBuffer()), image)
    const thumb = await fetch(app.url + path + '/media/' + before.id + '/thumb', { headers: admin })
    assert.equal((await sharp(Buffer.from(await thumb.arrayBuffer())).metadata()).width, 360)
    const transform = constrainTransform(before, { scale: 1.4, rotation: 17, offsetX: .04, offsetY: -.07 })
    const form = {
      revision: null, title: 'Тестовая работа', service: 'Консультация', category: 'Консультации',
      description: 'Проверка', position: 3, status: 'draft',
      before: { assetId: before.id, transform }, after: { assetId: after.id, transform: defaultTransform },
    }
    assert.equal((await save({ ...form, before: { ...form.before, transform: { ...transform, scale: .2 } } })).status, 400)
    assert.equal((await save({ ...form, after: undefined })).status, 400)
    const saved = await save(form)
    assert.equal(saved.status, 200)
    const draft = await saved.json()
    assert.deepEqual(draft.before.transform, transform)
    assert.deepEqual(draft.after.transform, defaultTransform)
    assert.deepEqual(await listPublic(), [])
    assert.equal((await save({ ...form, revision: draft.revision, status: 'published', service: ' ' })).status, 400)

    const publish = { ...form, revision: draft.revision, status: 'published' }
    const writes = await Promise.all([save(publish), save(publish)])
    assert.deepEqual(writes.map((response) => response.status).sort(), [200, 409])
    let [published] = await listPublic()
    assert.deepEqual(published.before.transform, transform)
    assert.equal(published.before.asset, undefined)
    const firstPublishedMedia = published.before.src
    const media = await fetch(app.url + firstPublishedMedia)
    assert.equal(media.status, 200)
    assert.equal(media.headers.get('cache-control'), 'no-store')
    const metadata = await sharp(Buffer.from(await media.arrayBuffer())).metadata()
    assert.equal(metadata.format, 'webp')
    assert.equal(metadata.exif, undefined)

    await app.stop()
    app = await server()
    ;[published] = await listPublic()
    assert.equal(published.id, id)
    assert.deepEqual(published.before.transform, transform)
    const entry = JSON.parse(await readFile(join(storage, 'works', id, 'entry.json'), 'utf8'))
    const unpublished = await save({ ...publish, revision: entry.revision, status: 'draft' })
    assert.equal(unpublished.status, 200)
    assert.deepEqual(await listPublic(), [])
    assert.equal((await fetch(app.url + firstPublishedMedia)).status, 404)
    const record = await unpublished.json()
    const deleted = await fetch(app.url + path, {
      method: 'DELETE', headers: { ...admin, 'If-Match': record.revision },
    })
    assert.equal(deleted.status, 204)
    await assert.rejects(stat(join(storage, 'works', id)), { code: 'ENOENT' })
    assert.equal((await fetch(app.url + path + '/media/' + before.id + '/preview', { headers: admin })).status, 404)
  } finally {
    await app.stop()
    await rm(storage, { recursive: true, force: true })
  }
})
