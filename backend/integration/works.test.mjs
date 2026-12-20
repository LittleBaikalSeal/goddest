import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import sharp from 'sharp'
import { Bot } from 'grammy'
import { auth, media, origin } from './admin-http.mjs'
import { createDispatcher } from '../dist/features/telegram/dispatcher.js'
import { defaultTransform } from '../../shared/work-frame.mjs'

const api = origin + '/api/v1/works'
const admin = origin + '/api/admin/v1/works'
const headers = { authorization: auth(1), 'content-type': 'application/json' }
const image = background => sharp({ create: { width: 2400, height: 1400, channels: 3, background } }).png().toBuffer()

async function request(path, method, data, work, expected = 200) {
  const response = await fetch(admin + path, {
    method, headers: work ? { ...headers, 'if-match': '"' + work.revision + '"' } : headers,
    body: JSON.stringify(data),
  })
  const body = response.status === 204 ? null : await response.json()
  assert.equal(response.status, expected, JSON.stringify(body))
  if (body?.revision) assert.equal(response.headers.get('etag'), '"' + body.revision + '"')
  return body
}

test('work drafts, preview coordinates, visibility, filtering and concurrent edits', async t => {
  const id = randomUUID()
  const categoryId = randomUUID()
  const service = randomUUID()
  const query = (sql, args) => media.pool.query(sql, args)
  await query("INSERT INTO service_categories(id,title,slug,status,published_at) VALUES($1,'Test',$1::uuid::text,'published',now())", [categoryId])
  t.after(async () => {
    await query('DELETE FROM works WHERE id=$1', [id])
    await query('DELETE FROM services WHERE id=$1', [service])
    await query('DELETE FROM service_categories WHERE id=$1', [categoryId])
  })
  await query("INSERT INTO services(id,title,slug,category_id,status,published_at) VALUES($1,'Test',$1::uuid::text,$2,'published',now())", [service, categoryId])
  const path = '/' + id
  const draft = { title: id, serviceIds: [service], categoryId }
  const empty = await request('', 'POST', { id, ...draft }, null, 201)
  const upload = async color => {
    const r = await fetch(origin + '/api/admin/v1/media?purpose=work', {
      method: 'POST', headers: { authorization: auth(1), 'content-type': 'application/octet-stream' }, body: await image(color),
    })
    assert.equal(r.status, 201)
    const photo = await r.json()
    assert.deepEqual(photo.preview, { width: 1920, height: 1120 })
    return { assetId: photo.assetId, transform: defaultTransform }
  }
  const after = await upload('blue')
  const one = await request(path, 'PUT', { ...draft, after }, empty)
  assert.equal(one.before, null)
  await request(path + '/status', 'PATCH', { status: 'published' }, one, 422)
  const before = await upload('red')
  await request(path, 'PUT', { ...draft, before, after: before }, one, 422)
  await request(path, 'PUT', { ...draft, before, after, consent: true }, one, 422)
  const transform = { offsetX: .123456789012, offsetY: -.0678912345, rotation: -27.13, scale: 2.98 }
  const data = { ...draft, before: { ...before, transform }, after }
  await request(path, 'PUT', { ...data, before: { ...before, transform: { ...transform, scale: 1 } } }, one, 422)
  const pair = await request(path, 'PUT', data, one)
  await request(path, 'PUT', data, one, 412)
  assert.deepEqual((await request(path, 'GET')).before.transform, transform)
  const url = origin + '/api/v1/media/works/' + id + '/' + before.assetId + '/work-preview/1.webp'
  assert.equal((await fetch(url)).status, 404)
  const published = await request(path + '/status', 'PATCH', { status: 'published' }, pair)
  const get = async serviceId => (await (await fetch(api + '?serviceId=' + serviceId)).json()).items
  const [work] = await get(service)
  assert.equal(work.id, id)
  assert.deepEqual(work.before.transform, transform)
  assert.equal(work.before.width, 1920)
  assert.equal(work.after.height, 1120)
  assert.deepEqual(work.after.transform, defaultTransform)
  assert.equal(work.revision, undefined)
  assert.equal(work.consent, undefined)
  assert.deepEqual(await get(randomUUID()), [])
  assert.equal((await fetch(url)).status, 200)
  assert.equal((await fetch(url.replace('work-preview', 'thumb'))).status, 404)
  const privateUrl = origin + '/api/admin/v1/media/' + before.assetId
  assert.equal((await fetch(privateUrl + '/thumb', { headers: { authorization: auth(2) } })).status, 200)
  assert.equal((await fetch(privateUrl + '/original', { headers: { authorization: auth(2) } })).status, 404)
  await query("UPDATE services SET status='hidden' WHERE id=$1", [service])
  assert.equal((await fetch(api + path)).status, 404)
  assert.equal((await fetch(url)).status, 404)
  await query("UPDATE services SET status='published' WHERE id=$1", [service])
  const hidden = await request(path + '/status', 'PATCH', { status: 'hidden' }, published)
  assert.equal((await fetch(url)).status, 404)
  assert.deepEqual(hidden.before.transform, transform)
  await request(path, 'DELETE', undefined, hidden, 204)
  assert.equal((await fetch(api + path)).status, 404)
})

test('Telegram pair becomes a private draft in the same admin API', async t => {
  const categoryId = randomUUID()
  await media.pool.query("INSERT INTO service_categories(id,title,slug,status,published_at) VALUES($1,'Bot',$1::uuid::text,'published',now())", [categoryId])
  t.after(async () => {
    await media.pool.query('DELETE FROM works WHERE category_id=$1', [categoryId])
    await media.pool.query('DELETE FROM service_categories WHERE id=$1', [categoryId])
  })
  const token = '123:test'
  const bot = new Bot(token, { botInfo: { id: 123, is_bot: true, username: 'test_bot', first_name: 'Test' } })
  bot.use(createDispatcher({ botToken: token, mode: 'telegram', adminIds: new Set([1]) }, media))
  const replies = []
  bot.api.config.use(async (_, method, payload) => {
    if (method === 'sendMessage') replies.push(payload.text)
    return { ok: true, result: method === 'getFile' ? { file_path: payload.file_id } : true }
  })
  const original = globalThis.fetch
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    if (!String(url).startsWith('https://api.telegram.org/file/')) return original(url, options)
    return new Response(await image(url.endsWith('first') ? 'black' : 'white'))
  })
  const from = { id: 1, first_name: 'Test', is_bot: false }
  const message = { from, chat: { id: 1, type: 'private' }, message_id: 1, date: 1 }
  await bot.handleUpdate({ update_id: 1, callback_query: { from, message, id: 'a', data: 'category:' + categoryId } })
  for (const [i, file_id] of ['first', 'second'].entries())
    await bot.handleUpdate({ update_id: 2 + i, message: { ...message, photo: [{ file_id }] } })
  assert.match(replies.at(-1), /Черновик сохранён/)
  const { items: [work] } = await request('?categoryId=' + categoryId, 'GET')
  assert.equal(work.status, 'draft')
  assert.equal(work.before.asset.width, 1920)
  assert.deepEqual(work.after.transform, defaultTransform)
  assert.equal((await fetch(api + '/' + work.id)).status, 404)
})
