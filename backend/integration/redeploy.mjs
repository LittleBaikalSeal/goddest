// Feed to "node --input-type=module - create|verify" inside an isolated staging app only.
import assert from 'node:assert/strict'
import { createHmac } from 'node:crypto'
import sharp from 'sharp'
import { secret, databaseConfig } from './dist/config.js'
import { createPool } from './dist/db/pool.js'
import { accessStore } from './dist/features/admin/access.js'

assert.equal(process.env.TEST_ISOLATED, 'yes')
assert.equal(process.env.MINI_APP_URL, 'https://fixture.invalid/admin/')
assert.equal(process.env.OWNER_TELEGRAM_IDS, '1')
const pool = createPool(databaseConfig(process.env))
const access = accessStore(pool, new Set([1]))
const origin = 'http://127.0.0.1:3001'
const name = 'Fixture 11'
const api = origin + '/api/admin/v1'
if (process.argv[2] === 'create') {
  const invite = await access.invite(1)
  await access.claim(invite.token, { id: 2, first_name: 'Fixture' })
  assert.ok(await access.decide(1, invite.id, true))
}
await pool.end()
const data = new URLSearchParams({ auth_date: String(Math.floor(Date.now()/1000)), user: JSON.stringify({ id: 2 }) })
const key = createHmac('sha256','WebAppData').update(secret(process.env,'BOT_TOKEN')).digest()
data.set('hash', createHmac('sha256',key).update([...data].map(pair => pair.join('=')).join('\n')).digest('hex'))
const authorization = 'tma ' + data
const session = await fetch(origin + '/api/admin/session', { headers: { authorization } })
assert.equal((await session.json()).role, 'admin')
if (process.argv[2] === 'create') {
  const bytes = await sharp({ create: { width: 80, height: 110, channels: 4, background: 'blue' } }).png().toBuffer()
  const upload = await fetch(api + '/media?purpose=card', {
    method: 'POST', headers: { authorization, 'content-type': 'application/octet-stream' }, body: bytes,
  })
  assert.equal(upload.status, 201)
  const { assetId } = await upload.json()
  const headers = { authorization, 'content-type': 'application/json' }
  const draft = await fetch(api + '/products', { method: 'POST', headers,
    body: JSON.stringify({ title: name, amount: 100, url: null, imageId: assetId, position: 1 }) })
  assert.equal(draft.status, 201)
  const { id, revision } = await draft.json()
  const publish = await fetch(api + '/products/' + id + '/status', {
    method: 'PATCH', headers: { ...headers, 'if-match': '"' + revision + '"' },
    body: JSON.stringify({ status: 'published' }),
  })
  assert.equal(publish.status, 200)
}
const { items } = await (await fetch(origin + '/api/v1/products')).json()
const item = items.find(row => row.title === name)
assert.equal(item.amount, 100)
const photo = await fetch(origin + item.image)
assert.equal(photo.status, 200)
assert.ok((await photo.arrayBuffer()).byteLength)
console.log('Verified admin grant, published product and photo', item.id)
