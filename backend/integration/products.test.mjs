import assert from 'node:assert/strict'
import test from 'node:test'
import sharp from 'sharp'
import { auth, media, origin } from './admin-http.mjs'

test('Products validate media ownership, publication, revisions and asset retention', async t => {
  const api = origin + '/api/admin/v1/products'
  const files = origin + '/api/admin/v1/media'
  const publicItems = async () => (await (await fetch(origin + '/api/v1/products')).json()).items
  const headers = { authorization: auth(1), 'content-type': 'application/json' }
  const bytes = await sharp({ create: { width: 80, height: 110, channels: 4, background: 'blue' } }).png().toBuffer()
  const upload = await fetch(files + '?purpose=card', {
    method: 'POST', headers: { authorization: auth(1), 'content-type': 'application/octet-stream' }, body: bytes,
  })
  assert.equal(upload.status, 201)
  const { assetId } = await upload.json()
  const fields = { title: 'Товар', amount: null, url: null, imageId: assetId, position: 1 }
  const create = (data, id = 1) => fetch(api, {
    method: 'POST', headers: { ...headers, authorization: auth(id) }, body: JSON.stringify(data),
  })
  assert.equal((await fetch(api)).status, 401)
  assert.equal((await create(fields, 2)).status, 422)
  for (const patch of [{ amount: -1 }, { amount: .55 }, { url: 'javascript:void(0)' },
    { url: 'https://example.invalid/a\u0000b' }, { url: 'https://user@example.invalid' }, { title: '' }])
    assert.equal((await create({ ...fields, ...patch })).status, 422)
  const result = await create(fields)
  assert.equal(result.status, 201)
  const draft = await result.json()
  t.after(() => media.pool.query('DELETE FROM products WHERE id=$1', [draft.id]))
  const find = async () => (await publicItems()).find(item => item.id === draft.id)
  assert.equal(await find(), undefined)
  const update = (row, body, status = false) => fetch(api + '/' + draft.id + (status ? '/status' : ''), {
    method: status ? 'PATCH' : 'PUT', headers: { ...headers, 'if-match': '"' + row.revision + '"' },
    body: JSON.stringify(body),
  })
  const results = await Promise.all([199, 255].map(amount => update(draft, { ...fields, amount })))
  assert.deepEqual(results.map(r => r.status).sort(), [200, 412])
  const saved = await results.find(r => r.ok).json()
  const published = await (await update(saved, { status: 'published' }, true)).json()
  const item = await find()
  assert.equal(item.amount, saved.amount)
  assert.equal(item.revision, undefined)
  assert.equal((await fetch(origin + item.image)).status, 200)
  assert.equal((await update(published, { status: 'hidden' }, true)).status, 200)
  assert.equal(await find(), undefined)
  assert.equal((await fetch(origin + item.image)).status, 404)
  const file = await fetch(files + '/' + assetId, { headers })
  const removal = await fetch(files + '/' + assetId, { method: 'DELETE', headers: { ...headers, 'if-match': file.headers.get('etag') } })
  assert.equal(removal.status, 409)
})
