import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import sharp from 'sharp'
import { auth, media, origin } from './admin-http.mjs'

test('HTTP request id is server generated and shared by media metadata and admin_audit',async () => {
  const spoof = randomUUID()
  const headers = {authorization:auth(1),'X-Request-Id':spoof,'content-type':'application/octet-stream'}
  const body = await sharp({create:{width:64,height:64,channels:3,background:'white'}}).png().toBuffer()
  const response = await fetch(origin+'/api/admin/v1/media?purpose=card',{method:'POST',headers,body})
  assert.equal(response.status,201)
  const {assetId} = await response.json()
  const id = response.headers.get('x-request-id')
  assert.notEqual(id,spoof)
  const {rows} = await media.pool.query("SELECT request_id FROM admin_audit WHERE action='media.upload' AND entity_id=$1",[assetId])
  assert.deepEqual(rows,[{request_id:id}])
  const bad = await fetch(origin+'/api/admin/v1/media?purpose=card',{method:'POST',headers,body:'invalid'})
  assert.equal(bad.status,415)
  assert.equal((await bad.json()).error.requestId,bad.headers.get('x-request-id'))
  assert.notEqual(id,bad.headers.get('x-request-id'))
})

test('readiness detects unreachable PostgreSQL and MinIO and recovers on healthy connections',async () => {
  const {createReadiness} = await import('../dist/readiness.js')
  const {createPool} = await import('../dist/db/pool.js')
  const {storageConfig} = await import('../dist/config.js')
  const storage = storageConfig(process.env)
  const disconnected = createPool({host:'127.0.0.1',port:1,connectionTimeoutMillis:500})
  const checks = [
    createReadiness(disconnected,storage),
    createReadiness(media.pool,{...storage,endPoint:'127.0.0.1',port:1}),
    createReadiness(media.pool,storage),
  ]
  try {
    for (const [index,probe] of checks.entries()) assert.equal(await probe.check(),index === 2)
  } finally {
    for (const probe of checks) probe.close()
    await disconnected.end()
  }
})
