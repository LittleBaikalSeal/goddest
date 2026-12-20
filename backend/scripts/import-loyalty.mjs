// Initial content only. Never overwrite editorial changes or resurrect removed offers.
import assert from 'node:assert/strict'
import { createHash, randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { Client } from 'minio'
import { databaseConfig, storageConfig } from '../dist/config.js'
import { createPool, transaction } from '../dist/db/pool.js'
import { recordChange } from '../dist/db/audit.js'
import { maxImageBytes, renderImage } from '../dist/features/media/images.js'
import { save, readProgram, readOffers } from '../dist/features/loyalty/store.js'
import seed from './loyalty.json' with { type: 'json' }

const pool = createPool(databaseConfig(process.env))
const { bucket, ...options } = storageConfig(process.env)
const storage = new Client(options)
const digest = bytes => createHash('sha256').update(bytes).digest()
const requestId = randomUUID()
const uploaded = []

async function imageId(db, file) {
  const path = fileURLToPath(new URL('../../frontend/src/features/' + file, import.meta.url))
  const bytes = await readFile(path)
  assert.ok(bytes.length <= maxImageBytes)
  const sha = digest(bytes)
  const existing = await db.query(
    `SELECT a.id FROM media_assets a JOIN media_variants v ON a.id=v.asset_id
     WHERE a.sha256=$1 AND a.state='ready' AND a.uploader_id IS NULL AND v.profile='image' AND v.recipe=1`, [sha])
  if (existing.rowCount) return existing.rows[0].id

  const id = randomUUID()
  const { width, height, variants: [preview] } = await renderImage(path, 'card')
  const original = 'originals/' + id + '/source'
  const variant = 'variants/' + id + '/image/1.webp'
  for (const [key, data] of [[original, bytes], [variant, preview.data]]) {
    await storage.putObject(bucket, key, data, data.length, { 'Content-Type': 'image/webp' })
    uploaded.push(key)
    const hash = createHash('sha256')
    for await (const chunk of await storage.getObject(bucket, key)) hash.update(chunk)
    assert.deepEqual(hash.digest(), digest(data))
  }
  await db.query(
    `INSERT INTO media_assets(id,bytes,sha256,width,height,object_key,original_name,kind,state,mime,requested_profiles)
     VALUES ($1,$2,$3,$4,$5,$6,$7,'image','ready','image/webp',ARRAY['image'])`,
    [id, bytes.length, sha, width, height, original, file.split('/').pop()])
  await db.query(
    `INSERT INTO media_variants(asset_id,bytes,sha256,width,height,object_key,profile,recipe,mime)
     VALUES ($1,$2,$3,$4,$5,$6,'image',1,'image/webp')`,
    [id, preview.data.length, digest(preview.data), preview.info.width, preview.info.height, variant])
  return id
}

try {
  await transaction(pool, async db => {
    await db.query('LOCK TABLE loyalty_program,loyalty_offers IN SHARE ROW EXCLUSIVE MODE')
    if ((await db.query("SELECT FROM admin_audit WHERE action='loyalty_program.import' LIMIT 1")).rowCount) {
      console.log('Already imported. No changes.')
      return
    }
    assert.equal(await readProgram(db, true), null, 'Program already exists')
    assert.equal((await readOffers(db, true)).length, 0, 'Offers already exist')
    async function add(table, { image, slug, ...fields }) {
      const id = randomUUID()
      const data = { ...fields, imageId: await imageId(db, image) }
      await save(db, table, id, data, true, undefined, slug)
      const { rows: [row] } = await db.query(
        `UPDATE ${table} SET status='published',published_at=now() WHERE id=$1 RETURNING revision`, [id])
      await recordChange(db, {
        actor: 'system', requestId, action: table + '.import', entity: table,
        entityId: id, newRevision: row.revision, fields: Object.keys(data),
      })
    }
    await add('loyalty_program', seed.program)
    for (const [position, item] of seed.offers.entries())
      await add('loyalty_offers', { ...item, position, description: '', conditions: null })
    assert.equal((await readOffers(db, false)).length, seed.offers.length)
  })
} catch (error) {
  for (const key of uploaded) {
    const used = await pool.query('SELECT FROM media_assets WHERE object_key=$1 UNION ALL SELECT FROM media_variants WHERE object_key=$1', [key])
    if (!used.rowCount) await storage.removeObject(bucket, key)
  }
  throw error
} finally {
  await pool.end()
}
