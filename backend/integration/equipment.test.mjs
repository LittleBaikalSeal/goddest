import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import test from 'node:test'
import { auth, media, origin } from './admin-http.mjs'

const equipment = origin + '/api/v1/equipment'
const admin = origin + '/api/admin/v1/'
function request(path, method = 'GET', body, revision) {
  const headers = { authorization: auth(1), 'content-type': 'application/json' }
  if (revision) headers['if-match'] = '"' + revision + '"'
  return fetch(admin + path, { method, headers, body: JSON.stringify(body) })
}

test('Equipment maintains versions, validates links and respects catalogue visibility', async () => {
  assert.equal((await fetch(admin + 'equipment')).status, 401)
  const publicItem = async () => (await (await fetch(equipment)).json()).items.find(row => row.slug === 'clion')
  assert.equal((await publicItem()).revision, undefined)
  const { items } = await (await request('equipment')).json()
  const original = items.find(row => row.slug === 'clion')
  assert.ok(original.revision)
  const group = await (await request('service-categories', 'POST', {
    title: randomUUID(), position: 0, parentId: null,
  })).json()
  const service = {
    title: randomUUID(), categoryId: group.id, position: 0, showPrice: true, homePosition: null, cataloguePosition: null,
    priceItemIds: [], priceCategoryIds: [], equipmentIds: [],
    medicalCode: '', description: '', summary: '', cardTitle: '', cardImageId: null,
    heroImageId: null, specialistIds: [], details: [], characteristics: [{ name: 'A', value: 'B' }],
  }
  assert.equal((await request('services', 'POST', { ...service, characteristics: [{ name: 'A', value: '' }] })).status, 422)
  const draft = await (await request('services', 'POST', service)).json()
  assert.deepEqual(draft.characteristics, service.characteristics)
  const publish = async (path, row) => (await request(path + '/' + row.id + '/status', 'PATCH', {
    status: 'published',
  }, row.revision)).json()
  const published = await publish('services', draft)
  const put = (fields, revision) => request('equipment/' + original.id, 'PUT', fields, revision)
  const edited = { tags: ['A', 'B'], effect: randomUUID(), serviceIds: [published.id] }
  assert.equal((await put(edited)).status, 428)
  for (const invalid of [{ tags: ['A', 'A'] }, { effect: 'A'.repeat(281) }, { serviceIds: [randomUUID()] },
    { serviceIds: [published.id, published.id] }, { slug: 'invalid' }]) {
    assert.equal((await put({ ...edited, ...invalid }, original.revision)).status, 422)
  }
  const response = await put(edited, original.revision)
  assert.equal(response.status, 200)
  const updated = await response.json()
  assert.equal(response.headers.get('etag'), '"' + updated.revision + '"')
  assert.equal(updated.services[0].slug, published.slug)
  assert.equal((await put(edited, original.revision)).status, 412)
  assert.deepEqual((await publicItem()).services, [])
  const root = await publish('service-categories', group)
  assert.deepEqual((await publicItem()).services, updated.services)
  const serviceVersion = async () => (await request('services/' + published.id)).json()
  const linked = await serviceVersion()
  assert.notEqual(linked.revision, published.revision)
  assert.deepEqual(linked.equipmentIds, [original.id])
  assert.equal((await request('services/' + published.id, 'PUT', service, published.revision)).status, 412)
  assert.equal((await request('services/' + published.id, 'DELETE', undefined, linked.revision)).status, 409)
  const audit = await media.pool.query(
    'SELECT * FROM admin_audit WHERE entity_id=$1 AND action=$2 AND new_revision=$3',
    [original.id, 'equipment.update', updated.revision],
  )
  assert.equal(audit.rowCount, 1)
  assert.equal((await put({
    tags: original.tags, effect: original.effect, serviceIds: original.services.map(row => row.id),
  }, updated.revision)).status, 200)
  const unlinked = await serviceVersion()
  assert.notEqual(unlinked.revision, linked.revision)
  assert.deepEqual(unlinked.equipmentIds, [])
  assert.equal((await request('services/' + published.id, 'DELETE', undefined, unlinked.revision)).status, 204)
  assert.equal((await request('service-categories/' + root.id, 'DELETE', undefined, root.revision)).status, 204)
})

test('equipment excludes hidden content, retains links when saving legacy forms and rejects duplicate IDs', async () => {
  const { rows:[article] } = await media.pool.query(
    "INSERT INTO articles(title,type,summary,slug) VALUES('News','news','Summary',$1) RETURNING id", [randomUUID()])
  const { items } = await (await request('equipment')).json()
  const original = items.find(row => row.slug === 'pacer')
  const body = { tags: original.tags, effect: original.effect, serviceIds: original.services.map(s => s.id) }
  const put = (data, row) => request('equipment/' + original.id, 'PUT', data, row.revision)
  assert.equal((await put({ ...body, articleIds:[article.id,article.id] }, original)).status,422)
  assert.equal((await put({ ...body, videoIds:[randomUUID()] }, original)).status,422)
  const updated = await (await put({ ...body, articleIds:[article.id], videoIds:[] }, original)).json()
  assert.deepEqual(updated.articleIds,[article.id])
  const legacy = await (await put(body, updated)).json()
  assert.deepEqual(legacy.articleIds,[article.id])
  const visible = (await (await fetch(equipment)).json()).items.find(row=>row.id === original.id)
  assert.deepEqual(visible.articleIds,[])
  assert.deepEqual(visible.videos,[])
  await media.pool.query('DELETE FROM articles WHERE id=$1',[article.id])
})
