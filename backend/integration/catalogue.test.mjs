import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import test from 'node:test'
import sharp from 'sharp'
import { auth, origin } from './admin-http.mjs'

function admin(path, method = 'GET', data, row, user = 1) {
  const headers = { authorization: auth(user), 'content-type': 'application/json' }
  if (row) headers['if-match'] = '"' + row.revision + '"'
  return fetch(origin + '/api/admin/v1/' + path, { method, headers, body: JSON.stringify(data) })
}
async function result(response, status = 200) {
  const data = await response.json()
  assert.equal(response.status, status, JSON.stringify(data))
  if (data.revision) assert.equal(response.headers.get('etag'), '"' + data.revision + '"')
  return data
}
test('catalogue publication, subtree visibility, prices, ownership and revisions', async () => {
  const site = origin + '/api/v1/'
  const create = async (key, fields) => result(await admin(key, 'POST', fields), 201)
  const status = async (key, row, status = 'published') =>
    result(await admin(key + '/' + row.id + '/status', 'PATCH', { status }, row))
  const remove = async (key, row, expected = 204) =>
    assert.equal((await admin(key + '/' + row.id, 'DELETE', undefined, row)).status, expected)
  const group = { title: randomUUID(), parentId: null, position: 0 }
  const groups = 'service-categories'
  assert.equal((await fetch(origin + '/api/admin/v1/catalogue')).status, 401)
  assert.equal((await admin(groups, 'POST', group, null, 3)).status, 403)
  const root = await create(groups, group)
  const child = await status(groups, await create(groups, { ...group, parentId: root.id }))
  assert.equal((await admin(groups + '/' + root.id, 'PUT', { ...group, parentId: child.id }, root)).status, 422)
  const upload = await fetch(origin + '/api/admin/v1/media?purpose=card', {
    method: 'POST',
    headers: { authorization: auth(1), 'Content-Type': 'application/octet-stream' },
    body: await sharp({ create: { width: 64, height: 64, channels: 3, background: 'red' } })
      .png()
      .toBuffer(),
  })
  const { assetId } = await upload.json()
  assert.ok(assetId)
  const category = await status('price-categories', await create('price-categories', group))
  const price = async amount => status('price-items', await create('price-items', {
    title: randomUUID(), description: '', medicalCode: '', durationMin: null, imageId: null, isNew: false,
    priceKind: 'fixed', position: 0, options: [{ amount, oldAmount: null, amountMax: null, label: '' }],
    placements: [{ categoryId: category.id, position: 0 }],
  }))
  const firstPrice = await price(12345)
  const secondPrice = await price(70000)
  const data = {
    title: randomUUID(),
    position: 0,
    categoryId: child.id,
    medicalCode: '',
    showPrice: true,
    homePosition: null,
    cataloguePosition: null,
    equipmentIds: [],
    priceItemIds: [firstPrice.id],
    priceCategoryIds: [],
    description: '',
    summary: '',
    cardTitle: '',
    heroImageId: assetId,
    cardImageId: null,
    specialistIds: [],
    details: [],
  }
  const other = await status('services', await create('services', { ...data, title: randomUUID(), priceItemIds: [secondPrice.id] }))
  for (const bad of [
    { amount: 12345 },
    { amount: -1 },
    { oldAmount: 12345 },
    { amount: 2.5 },
    { kind: 'procedure' },
    { relatedIds: [other.id] },
  ]) {
    assert.equal((await admin('services', 'POST', { ...data, ...bad })).status, 422)
  }
  assert.equal((await admin('services', 'POST', data, null, 2)).status, 422)
  assert.equal((await admin('services', 'POST', { ...data, priceIds: [] })).status, 422)
  const draft = await create('services', data)
  const item = await status('services', draft)
  const url = site + 'services/' + item.slug
  assert.equal((await fetch(url)).status, 404)
  assert.equal((await admin('services/' + item.id, 'PUT', data, draft)).status, 412)
  const published = await status(groups, root)
  const service = await result(await fetch(url))
  assert.equal('relatedIds' in service, false)
  assert.equal('relatedIds' in draft, false)
  assert.equal(service.amount, 12345)
  assert.equal(service.kind, undefined)
  assert.equal(service.revision, undefined)
  assert.equal((await fetch(origin + service.heroImage)).status, 200)
  const hidden = await status('services', other, 'hidden')
  assert.deepEqual(await result(await fetch(url)), service)
  const off = await status(groups, published, 'hidden')
  assert.equal((await fetch(origin + service.heroImage)).status, 404)
  await remove('services', item)
  await remove('services', hidden)
  await remove(groups, child)
  await remove(groups, off)
  await remove('price-items', firstPrice)
  await remove('price-items', secondPrice)
  await remove('price-categories', category)
})

test('service category order is atomic on stale revision', async () => {
  const key = 'service-categories'
  const add = async (position) =>
    result(await admin(key, 'POST', { title: randomUUID(), position, parentId: null }), 201)
  const original = [await add(0), await add(1)]
  const order = original
    .map(({ id, revision }, i) => ({ id, revision, position: 1 - i }))
    .sort((a, b) => a.id.localeCompare(b.id))
  const move = (rows) => admin(key + '/order', 'PATCH', { rows })
  assert.equal((await move([order[0], { ...order[1], revision: randomUUID() }])).status, 412)
  const changed = await result(await move(order))
  for (const entry of order) {
    const row = changed[key].find((c) => c.id === entry.id)
    assert.equal(row.position, entry.position)
    assert.notEqual(row.revision, entry.revision)
    assert.equal((await admin(key + '/' + row.id, 'DELETE', undefined, row)).status, 204)
  }
})
