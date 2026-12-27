import assert from 'node:assert/strict'
import { createHmac, randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { mkdtemp, rm } from 'node:fs/promises'
import { after } from 'node:test'
import { Client } from 'minio'
import { createApp } from '../dist/app.js'
import { databaseConfig, storageConfig } from '../dist/config.js'
import { createPool } from '../dist/db/pool.js'

assert.equal(process.env.TEST_ISOLATED, 'yes')
const tmpDir = await mkdtemp('/tmp/media-test-')
const pool = createPool(databaseConfig(process.env))
const { bucket, ...options } = storageConfig(process.env)
const storage = new Client(options)
const media = { pool, storage, bucket, tmpDir }
const botToken = randomUUID()
const app = createApp({ mode: 'telegram', botToken, ownerIds: new Set([1, 2]) }, undefined, undefined, media)
const server = app.listen(0, '127.0.0.1')
await once(server, 'listening')
after(async () => {
  server.close()
  await pool.end()
  await rm(tmpDir, { recursive: true, force: true })
})
const origin = 'http://127.0.0.1:' + server.address().port
function auth(id, first_name) {
  const values = new URLSearchParams({ auth_date: String(Math.floor(Date.now()/1000)), user: JSON.stringify({ id, first_name }) })
  const secret = createHmac('sha256','WebAppData').update(botToken).digest()
  values.set('hash',createHmac('sha256',secret).update([...values].map(pair => pair.join('=')).join('\n')).digest('hex'))
  return 'tma ' + values
}

export { auth, media, origin }
