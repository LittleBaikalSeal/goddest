// Run after the build and migrations, with edits paused on the isolated copy.
import assert from 'node:assert/strict'
import { createHash, randomUUID } from 'node:crypto'
import { Client } from 'minio'
import { databaseConfig, storageConfig } from '../dist/config.js'
import { recordChange } from '../dist/db/audit.js'
import { createPool, transaction } from '../dist/db/pool.js'
import { schemaReady } from '../dist/db/schema.js'
import { maxImageBytes, thumbnail } from '../dist/features/media/images.js'
import { readPrices } from '../dist/features/prices/read.js'

const args = process.argv.slice(2)
assert.ok(!args.length || (args.length === 1 && ['--preview', '--apply'].includes(args[0])),
  'Usage: node scripts/price-thumbnails.mjs [--preview | --apply]')
const apply = args[0] === '--apply'
const config = databaseConfig(process.env)
const { bucket, ...storage } = storageConfig(process.env)
const local = host => host === '127.0.0.1' || host === 'localhost'
const compose = config.host === 'postgres' && config.port === 5432
  && storage.endPoint === 'minio' && storage.port === 9000
const demo = local(config.host) && config.port === 55707 && local(storage.endPoint) && storage.port === 59707
const dev = local(config.host) && config.port === 55532 && local(storage.endPoint) && storage.port === 59001
assert.ok(config.database === 'goddess' && (compose || demo || (!apply && dev)), 'Check PostgreSQL and MinIO endpoints')
if (apply) {
  assert.ok(process.env.TEST_ISOLATED === 'yes' && process.env.NODE_ENV !== 'production', 'Isolated copy only')
  assert.ok(config.max >= 2, 'Two database connections required for the GC lock')
}
const pool = createPool(config)
const client = new Client(storage)
const digest = data => createHash('sha256').update(data).digest()

async function missing(db) {
  const { items, categories } = await readPrices(db, false)
  const ids = new Set()
  for (const url of [...items.flatMap(i => [i.image, i.serviceImage]), ...categories.map(c => c.image)]) {
    if (!url || url.endsWith('/thumb/1.webp')) continue
    const match = /^\/api\/v1\/media\/(?:services|prices|price-categories)\/[a-f0-9-]{36}\/([a-f0-9-]{36})\/image\/1\.webp$/.exec(url)
    assert.ok(match, 'Unexpected price image URL')
    ids.add(match[1])
  }
  const { rows } = await db.query(`SELECT a.id,v.object_key,v.bytes,v.sha256
    FROM media_assets a JOIN media_variants v ON v.asset_id=a.id
    WHERE a.id=ANY($1::uuid[]) AND a.kind='image' AND a.state='ready' AND a.upload_expires_at IS NULL
      AND v.profile='image' AND v.recipe=1 AND v.mime='image/webp'
      AND NOT EXISTS (SELECT FROM media_variants t
        WHERE (t.asset_id=a.id AND t.profile='thumb' AND t.recipe=1)
           OR t.object_key='variants/'||a.id||'/thumb/1.webp')
    ORDER BY a.id`, [[...ids]])
  assert.equal(rows.length, ids.size, 'Immutable upload or conflicting variant, check media before retrying')
  return rows
}

async function verified(key, size, sha) {
  assert.ok(size > 0 && size <= maxImageBytes, 'Unexpected image size: ' + key)
  const data = Buffer.alloc(size)
  let offset = 0
  for await (const chunk of await client.getObject(bucket, key)) {
    assert.ok(offset + chunk.length <= size, 'Oversized object: ' + key)
    offset += chunk.copy(data, offset)
  }
  assert.ok(offset === size && digest(data).equals(sha), 'Image verification failed: ' + key)
  return data
}

async function prepare(source) {
  const { id, object_key, bytes, sha256 } = source
  assert.equal(object_key, 'variants/' + id + '/image/1.webp')
  const image = await verified(object_key, Number(bytes), sha256)
  const { data, info } = await thumbnail(image).toBuffer({ resolveWithObject: true })
  const key = 'variants/' + id + '/thumb/1.webp'
  const sha = digest(data)
  // Reuse a previous interrupted PUT only if its bytes match this recipe.
  try {
    await verified(key, data.length, sha)
  } catch (error) {
    if (error.code !== 'NoSuchKey' && error.code !== 'NotFound') throw error
    if (apply) {
      await client.putObject(bucket, key, data, data.length, { 'Content-Type': 'image/webp', 'If-None-Match': '*' })
      await verified(key, data.length, sha)
    }
  }
  return { id, key, sha, bytes: data.length, width: info.width, height: info.height }
}

let lock
try {
  assert.ok(await schemaReady(pool), 'Check migrations')
  if (apply) {
    // Keep GC from removing unregistered objects during recovery. No open SQL transaction during S3 I/O.
    lock = await pool.connect()
    assert.ok((await lock.query('SELECT pg_try_advisory_lock(81020,1) AS acquired')).rows[0].acquired,
      'Backup, GC or another thumbnail run in progress')
  }
  const sources = await transaction(pool, async db => {
    await db.query('SET TRANSACTION READ ONLY')
    return missing(db)
  }, 'repeatable read')
  const thumbs = []
  for (const source of sources) thumbs.push(await prepare(source))
  if (apply && thumbs.length) {
    const requestId = randomUUID()
    await transaction(pool, async db => {
      assert.deepEqual(await missing(db), sources, 'Price images changed, rerun preview')
      for (const thumb of thumbs) {
        const { id, key, sha, bytes, width, height } = thumb
        await db.query(`INSERT INTO media_variants(asset_id,profile,recipe,object_key,mime,bytes,sha256,width,height)
          VALUES ($1,'thumb',1,$2,'image/webp',$3,$4,$5,$6)`, [id, key, bytes, sha, width, height])
        await recordChange(db, { actor: 'system', requestId, action: 'media.priceThumbnail',
          entity: 'media', entityId: id, fields: ['thumb'] })
      }
    }, 'repeatable read')
  }
  console.log(JSON.stringify({ apply, missing: sources.length, added: apply ? thumbs.length : 0 }))
} finally {
  lock?.release(true)
  await pool.end()
}
