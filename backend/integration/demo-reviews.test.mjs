import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import sharp from 'sharp'
import { auth, media, origin } from './admin-http.mjs'

test('demo visibility is server-controlled and applies to public media as well as reviews', async t => {
  const { pool } = media
  const headers = { authorization: auth(1), 'content-type': 'application/octet-stream' }
  const jpg = await sharp({ create: { width: 100, height: 100, channels: 3, background: 'blue' } }).jpeg().toBuffer()
  const upload = await fetch(origin + '/api/admin/v1/media?purpose=review', { method: 'POST', headers, body: jpg })
  assert.equal(upload.status, 201)
  const { assetId } = await upload.json()
  const id = randomUUID()
  const body = { id, author: 'Тест', date: '2026-01-02', branchId: null, rating: 5, text: 'Тест интерфейса',
    source: 'manual', status: 'published', serviceIds: [], specialistIds: [], photos: [assetId], video: null }
  headers['content-type'] = 'application/json'
  const admin = origin + '/api/admin/v1/reviews'
  const published = async () => (await (await fetch(origin + '/api/v1/reviews?demo=1')).json()).items.find(r => r.id === id)
  const create = data => fetch(admin, { method: 'POST', headers, body: JSON.stringify(data) })
  assert.equal((await create({ ...body, isDemo: true })).status, 422)
  const response = await create(body)
  assert.equal(response.status, 201)
  t.after(() => pool.query('DELETE FROM reviews WHERE id=$1', [id]))
  const row = await published()
  assert.equal(row.isDemo, false)
  const photo = origin + row.photos[0].url
  const env = process.env.NODE_ENV
  t.after(() => {
    if (env === undefined) delete process.env.NODE_ENV
    else process.env.NODE_ENV = env
  })
  process.env.NODE_ENV = 'production'
  assert.equal((await published()).id, id)
  assert.equal((await fetch(photo)).status, 200)
  await pool.query('UPDATE reviews SET demo_key=$1 WHERE id=$2', ['services-v1:test:' + id, id])
  assert.equal(await published(), undefined)
  assert.equal((await fetch(photo)).status, 404)
  const record = (await (await fetch(admin, { headers })).json()).items.find(r => r.id === id)
  assert.equal(record.isDemo, true)
  assert.equal(record.demo_key, undefined)
  const invalid = await fetch(admin + '/' + id, {
    method: 'PUT', headers: { ...headers, 'if-match': '"' + record.revision + '"' },
    body: JSON.stringify({ ...body, id: undefined, specialistIds: [randomUUID()], serviceIds: [randomUUID()] }),
  })
  assert.equal(invalid.status, 422)
  process.env.NODE_ENV = 'development'
  assert.equal((await published()).isDemo, true)
  assert.equal((await fetch(photo)).status, 200)
})
