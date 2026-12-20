// Initial content only. Never overwrite staff changes or resurrect deleted cards.
import assert from 'node:assert/strict'
import { randomUUID, createHash } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Client } from 'minio'
import { databaseConfig, storageConfig } from '../dist/config.js'
import { createPool, transaction } from '../dist/db/pool.js'
import { recordChange } from '../dist/db/audit.js'
import { uploadStream } from '../dist/features/media/uploads.js'
import { savePromotion } from '../dist/features/promotions/store.js'
import seed from './promotions.json' with { type: 'json' }

const pool = createPool(databaseConfig(process.env))
const { bucket, ...options } = storageConfig(process.env)
const storage = new Client(options)
const tmpDir = await mkdtemp(join(tmpdir(), 'goddess-promotions-'))
const actor = { actor: 'system', requestId: randomUUID() }
const action = 'promotions.import'
const assets = new Map()
const imported = async db => (await db.query('SELECT FROM admin_audit WHERE action=$1 LIMIT 1', [action])).rowCount

async function digest(stream) {
  const hash = createHash('sha256')
  for await (const chunk of stream) hash.update(chunk)
  return hash.digest('hex')
}

try {
  if (await imported(pool)) {
    console.log('Already imported. No changes.')
  } else {
    for (const fileName of new Set(seed.flatMap(item => [item.image,item.heroImage]).filter(Boolean))) {
      const file = new URL('../../frontend/src/features/promotions/assets/' + fileName, import.meta.url)
      const { assetId } = await uploadStream({ pool, storage, bucket, tmpDir }, createReadStream(file), actor,
        { purpose: 'card', fileName })
      assert.equal(await digest(await storage.getObject(bucket, 'originals/'+assetId+'/source')), await digest(createReadStream(file)))
      assets.set(fileName,assetId)
    }
    await transaction(pool, async db => {
      await db.query('LOCK TABLE promotions IN SHARE ROW EXCLUSIVE MODE')
      if (await imported(db)) return
      for (const [position, { slug, image, heroImage, combined, ...item }] of seed.entries()) {
        const id = randomUUID()
        const data = { ...item, cardTitle: item.cardTitle ?? null, position, startsOn: null,
          imageId: assets.get(image), heroImageId: assets.get(heroImage) ?? null }
        await savePromotion(db,id,data,undefined,undefined,slug,combined)
        const { rows: [saved] } = await db.query("UPDATE promotions SET status='hidden' WHERE id=$1 RETURNING revision", [id])
        await recordChange(db, { ...actor, action, entity: 'promotions', entityId: id,
          newRevision: saved.revision, fields: Object.keys(data) })
      }
    })
    console.log('Imported',seed.length,'promotions. Verified',assets.size,'original images.')
  }
} finally {
  await pool.end()
  await rm(tmpDir, { recursive: true, force: true })
}
