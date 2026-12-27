import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash, randomUUID } from 'node:crypto'
import { readFile, readdir } from 'node:fs/promises'
import { join } from 'node:path'
import { Readable } from 'node:stream'
import { test } from 'node:test'
import sharp from 'sharp'
import { auth, media, origin } from './admin-http.mjs'
import { collectMedia, collectOrphans } from '../dist/features/media/cleanup.js'
import { processVideo } from '../dist/features/media/video.js'

const { pool, storage, bucket, tmpDir } = media
const api = '/api/admin/v1/media'
function call(path, method='GET', body, headers={}, user=1) {
  return fetch(origin + api + path, { method, body, headers: { authorization: auth(user), ...headers } })
}
const image = await sharp({ create: { width: 600, height: 400, channels: 4, background: '#ff000080' } }).png().toBuffer()
const sha = data => createHash('sha256').update(data).digest('hex')
const videoPath = join(tmpDir, 'sample.mp4')
execFileSync('ffmpeg', ['-loglevel','error','-f','lavfi','-i','color=blue:s=320x240:d=1','-c:v','libx264',videoPath])
const video = await readFile(videoPath)

test('authorization, limits, actual format and corrupt media', async () => {
  assert.equal((await fetch(origin + api, { method:'POST', body:'x' })).status,401)
  assert.equal((await call('?purpose=wrong','POST',image)).status,422)
  assert.equal((await call('?purpose=work','POST','bad')).status,415)
  assert.equal((await call('?purpose=video','POST',image)).status,415)
  assert.equal((await call('?purpose=work','POST',Buffer.alloc(15*1024*1024+1))).status,413)
  const chunks = Readable.from([Buffer.alloc(10*1024*1024),Buffer.alloc(6*1024*1024)])
  assert.equal((await fetch(origin+api+'?purpose=work',{method:'POST',headers:{authorization:auth(1)},
    body:chunks,duplex:'half'})).status,413)
  assert.deepEqual(await readdir(tmpDir),['sample.mp4'])
})

test('work geometry, private originals, independent IDs, revisions and removal', async () => {
  const first = await call('?purpose=work','POST',image)
  assert.equal(first.status,201)
  const { assetId:id } = await first.json()
  const url = '/' + id
  const another = await (await call('?purpose=work','POST',image)).json()
  assert.notEqual(another.assetId,id)
  assert.equal((await call(url,'GET',undefined,{},2)).status,404)
  assert.deepEqual((await (await call(url)).json()).variants,['thumb','work-preview'])
  const thumb = await call(url+'/thumb')
  assert.equal((await sharp(Buffer.from(await thumb.arrayBuffer())).metadata()).width,360)
  const original = await call(url+'/original')
  assert.equal(original.headers.get('content-disposition'),'attachment')
  assert.equal(sha(Buffer.from(await original.arrayBuffer())),sha(image))
  assert.equal((await call(url,'DELETE')).status,428)
  assert.equal((await call(url,'DELETE',undefined,{'If-Match':'"wrong"'})).status,412)
  assert.equal((await call(url,'DELETE',undefined,{'If-Match':first.headers.get('etag')})).status,204)
  await collectMedia(pool,storage,bucket)
  await assert.rejects(storage.statObject(bucket,'originals/'+id+'/source'), { code:'NotFound' })
})

test('publication and attachment protect a private asset even on conditional GET', async () => {
  const { assetId:id } = await (await call('?purpose=interior','POST',image)).json()
  const branch = randomUUID()
  await pool.query("INSERT INTO branches(id,slug,address,phone,map_url) VALUES ($1,$2,'Office','12345678','https://example.org')",[branch,branch])
  await pool.query('INSERT INTO branch_media(branch_id,asset_id) VALUES ($1,$2)',[branch,id])
  const path = origin + '/api/v1/media/branches/' + branch + '/' + id + '/'
  assert.equal((await fetch(path+'image/1.webp')).status,404)
  const status = await call('/'+id)
  assert.equal((await call('/'+id,'DELETE',undefined,{'If-Match':status.headers.get('etag')})).status,409)
  await pool.query("UPDATE branches SET status='published',published_at=now() WHERE id=$1",[branch])
  const response = await fetch(path+'image/1.webp')
  assert.equal(response.status,200)
  const headers = { 'Cache-Control':'max-age=0', 'If-None-Match':response.headers.get('etag') }
  assert.equal((await fetch(path+'image/1.webp',{headers})).status,304)
  assert.equal((await fetch(path+'original/1.webp')).status,404)
  await pool.query("UPDATE branches SET status='hidden' WHERE id=$1",[branch])
  assert.equal((await fetch(path+'image/1.webp',{headers})).status,404)
})

test('lost COMMIT response retains original, delayed sweep checks age and DB', async () => {
  const name = randomUUID()
  media.pool = { query: pool.query.bind(pool), async connect() {
    const client = await pool.connect()
    return { release: broken => client.release(broken), async query(sql,args) {
      const result = await client.query(sql,args)
      if (sql === 'COMMIT') throw new Error('lost acknowledgement')
      return result
    } }
  } }
  try {
    assert.equal((await call('?purpose=portrait&fileName='+name,'POST',image)).status,503)
  } finally { media.pool = pool }
  const { rows:[row] } = await pool.query('SELECT object_key,sha256 FROM media_assets WHERE original_name=$1',[name])
  assert.equal(row.sha256.toString('hex'),sha(image))
  const orphan = 'originals/'+randomUUID()+'/source'
  await storage.putObject(bucket,orphan,image)
  const candidates = [row.object_key,orphan].map(name => ({ name,lastModified:new Date(0) }))
  const sweep = () => collectOrphans({ ...media, storage: {
    listObjectsV2: (_,prefix) => prefix==='originals/' ? candidates : [],
    removeObject: storage.removeObject.bind(storage),
  } })
  candidates[1].lastModified = new Date()
  await sweep()
  await storage.statObject(bucket,orphan)
  candidates[1].lastModified = new Date(0)
  await sweep()
  await storage.statObject(bucket,row.object_key)
  await assert.rejects(storage.statObject(bucket,orphan), {code:'NotFound'})
})

test('invalid video checksum cannot produce a published variant, retries stop', async () => {
  const { assetId:id } = await (await call('?purpose=video','POST',video)).json()
  const controller = new AbortController()
  for (let attempt=1; attempt<=3; attempt++) {
    await pool.query('UPDATE media_assets SET next_attempt_at=now() WHERE id=$1',[id])
    await processVideo({ ...media, storage: { getObject: async () => Readable.from([image]) } },controller.signal)
  }
  const status = await (await call('/'+id)).json()
  assert.equal(status.state,'failed')
  assert.deepEqual(status.variants,[])
  assert.equal((await call('/'+id+'/original')).status,404)
  await storage.statObject(bucket,'originals/'+id+'/source')
})

test('failed write to MinIO never registers media', async () => {
  const name = randomUUID()
  media.storage = { fPutObject: async () => { throw new Error('test outage') } }
  try {
    assert.equal((await call('?purpose=review&fileName='+name,'POST',image)).status,503)
  } finally { media.storage = storage }
  assert.equal((await pool.query('SELECT FROM media_assets WHERE original_name=$1',[name])).rowCount,0)
})

test('restartable video processing, private player grant and Range', async () => {
  const response = await call('?purpose=review-video','POST',video)
  assert.equal(response.status,202)
  const { assetId:id } = await response.json()
  const path = '/'+id
  assert.equal((await call(path+'/playback')).status,404)
  await processVideo(media,new AbortController().signal)
  const status = await (await call(path)).json()
  assert.equal(status.state,'ready')
  assert.deepEqual(status.variants,['playback'])
  const { url } = await (await call(path+'/access','POST')).json()
  const head = await fetch(origin+url,{method:'HEAD'})
  assert.equal(head.status,200)
  const range = await fetch(origin+url,{headers:{Range:'bytes=0-9'}})
  assert.equal(range.status,206)
  assert.equal((await range.arrayBuffer()).byteLength,10)
  assert.equal((await fetch(origin+url,{headers:{Range:'bytes=99999999-'}})).status,416)
  assert.equal((await fetch(origin+url,{headers:{Range:'bytes=0-9','If-Range':'"old"'}})).status,200)
  assert.equal((await fetch(origin+url.replace('/playback','/original'))).status,401)
  // Leave one queued original for the backup / restore drill.
  const drill = await call('?purpose=video&fileName=drill.mp4','POST',video)
  assert.equal(drill.status,202)
  // Reserve this task for recovery even when other suites run their own worker afterwards.
  await pool.query("UPDATE media_assets SET next_attempt_at=now()+interval '1 day' WHERE id=$1",[(await drill.json()).assetId])
})

test('the app can look up multipart uploads for large MP4 originals', async () => {
  const prefix = 'originals/' + randomUUID() + '/'
  const parts = []
  for await (const part of storage.listIncompleteUploads(bucket, prefix, true)) parts.push(part)
  assert.deepEqual(parts, [])
})
