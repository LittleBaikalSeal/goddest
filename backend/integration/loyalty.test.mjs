import assert from 'node:assert/strict'
import test from 'node:test'
import { auth, origin, media } from './admin-http.mjs'
import seed from '../scripts/loyalty.json' with { type: 'json' }

test('loyalty publication, independent codes, order and stale writes', async t => {
  const api = origin + '/api/v1/loyalty'
  const admin = origin + '/api/admin/v1/loyalty'
  const request = async (path, method, data, row, expected = 200) => {
    const headers = { authorization: auth(1), 'content-type': 'application/json' }
    if (row) headers['if-match'] = '"' + row.revision + '"'
    else if (method === 'PUT') headers['if-none-match'] = '*'
    const response = await fetch(admin + path, { method, headers, body: JSON.stringify(data) })
    const body = response.status === 204 ? null : await response.json()
    assert.equal(response.status, expected, JSON.stringify(body))
    return body
  }
  assert.equal((await fetch(admin)).status, 401)
  assert.equal((await fetch(api)).status, 404)
  const { image, ...fields } = seed.program
  const data = { ...fields, imageId: null }
  const program = await request('', 'PUT', data, null, 201)
  const ids = []
  t.after(async () => {
    await media.pool.query('DELETE FROM loyalty_offers WHERE id=ANY($1::uuid[])', [ids])
    await media.pool.query('DELETE FROM loyalty_program WHERE id=$1', [program.id])
  })
  await request('', 'PUT', data, null, 412)
  const draft = { title: 'Маска', description: '', conditions: null, points: null, position: 0, imageId: null, medicalCode: '' }
  await request('/offers', 'POST', { ...draft, serviceIds: [] }, null, 422)
  await request('/offers', 'POST', { ...draft, points: -1 }, null, 422)
  const offer = await request('/offers', 'POST', draft, null, 201)
  ids.push(offer.id)
  const path = '/offers/' + offer.id
  const publish = { status: 'published' }
  await request(path + '/status', 'PATCH', publish, offer, 422)
  const updated = await request(path, 'PUT', { ...draft, points: 850, medicalCode: 'TEST' }, offer)
  await request(path, 'PUT', draft, offer, 412)
  const first = await request(path + '/status', 'PATCH', publish, updated)
  const detail = api + '/offers/' + first.slug
  assert.equal((await fetch(detail)).status, 404)
  const visible = await request('/status', 'PATCH', publish, program)
  const second = await request('/offers', 'POST', { ...draft, points: 100, position: 1 }, null, 201)
  ids.push(second.id)
  const other = await request('/offers/' + second.id + '/status', 'PATCH', publish, second)
  const rows = [other, first].map(({ id, revision }, position) => ({ id, revision, position }))
  await request('/offers/order', 'PATCH', { rows })
  await request('/offers/order', 'PATCH', { rows }, null, 412)
  const { offers } = await (await fetch(api)).json()
  assert.deepEqual(offers.map(o => [o.points, o.medicalCode]), [[100, ''], [850, 'TEST']])
  assert.deepEqual(await (await fetch(detail)).json(), offers[1])
  assert.equal((await fetch(api + '/offers')).status, 404)
  await request('/status', 'PATCH', { status: 'hidden' }, visible)
  assert.equal((await fetch(detail)).status, 404)
  assert.equal((await fetch(api)).status, 404)
  await request(path, 'DELETE', undefined, await request(path, 'GET'), 204)
})
