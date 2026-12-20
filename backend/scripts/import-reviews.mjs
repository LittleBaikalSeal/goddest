// One-time import of the current manual reviews. Never overwrite subsequent edits.
import assert from 'node:assert/strict'
import { createHash, randomUUID } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Client } from 'minio'
import { z } from 'zod'
import { databaseConfig, storageConfig } from '../dist/config.js'
import { createPool, transaction } from '../dist/db/pool.js'
import { recordChange } from '../dist/db/audit.js'
import { uploadStream } from '../dist/features/media/uploads.js'
import { sourceLocation } from '../dist/features/reviews/parser.js'

const root = join(process.env.STORAGE_DIR || 'storage', 'reviews')
const state = JSON.parse(await readFile(join(root, 'reviews.json'), 'utf8'))
assert.equal(state.schemaVersion, 2)
const pool = createPool(databaseConfig(process.env))
const { bucket, ...options } = storageConfig(process.env)
const storage = new Client(options)
const tmpDir = await mkdtemp(join(tmpdir(), 'goddess-reviews-'))
const actor = { actor: 'system', requestId: randomUUID() }
const action = 'reviews.migrate'
async function hash(stream) {
  const sha = createHash('sha256')
  for await (const chunk of stream) sha.update(chunk)
  return sha.digest('hex')
}

try {
  const branches = new Map((await pool.query('SELECT id,slug FROM branches')).rows.map(b => [b.slug,b.id]))
  const pending = []
  for (const r of state.reviews) {
    z.uuid().parse(r.id)
    assert(r.sourceId === 'manual' && !r.video && !r.avatar && r.createdAt === r.importedAt,
      'Unexpected legacy data. Review before importing.')
    assert(branches.has(r.contactId), 'Missing branch for review ' + r.id)
    if ((await pool.query('SELECT FROM admin_audit WHERE action=$1 AND entity_id=$2', [action,r.id])).rowCount) continue
    const photos = []
    for (const photo of r.photos ?? []) {
      const dir = join(root, 'media', r.id, z.uuid().parse(photo.id))
      const fileName = (await readdir(dir)).find(name => /^original\.(jpg|jpeg|png|webp)$/.test(name))
      assert(fileName)
      const path = join(dir, fileName)
      const { assetId } = await uploadStream({ pool, storage, bucket, tmpDir }, createReadStream(path), actor,
        { purpose: 'review', fileName })
      for (const [file,key] of [[path, 'originals/'+assetId+'/source'], [join(dir,'preview.webp'), 'variants/'+assetId+'/work-preview/1.webp']]) {
        assert.equal(await hash(await storage.getObject(bucket,key)), await hash(createReadStream(file)))
      }
      photos.push(assetId)
    }
    pending.push({ r, photos })
  }
  const sources = state.sources.filter(s => branches.has(s.contactId))
  await transaction(pool, async db => {
    for (const s of sources) {
      const { provider, externalId, url } = sourceLocation(s.url)
      await db.query(`INSERT INTO review_sources(provider,organization_key,city_slug,branch_id,enabled,last_attempt_at,last_success_at,last_error,imported_count)
        VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) ON CONFLICT(provider,organization_key) DO NOTHING`,
      [provider,externalId,provider === '2gis' ? new URL(url).pathname.split('/')[1] : null,
        branches.get(s.contactId),s.enabled,s.lastAttempt,s.lastSuccess,s.error,s.imported ?? 0])
    }
    for (const { r, photos } of pending) {
      await db.query(`INSERT INTO reviews(id,author,body,rating,reviewed_at,branch_id,manual_provider,status,
        created_at,imported_at,updated_at,moderated_at,published_at)
        VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$9,$10,$11,$12)`,
      [r.id,r.author,r.text,r.rating,r.date,branches.get(r.contactId),r.source,r.status,r.createdAt,r.updatedAt,r.moderatedAt,r.publishedAt])
      await db.query(`INSERT INTO review_media(review_id,asset_id,kind,position)
        SELECT $1,id,'photo',n-1 FROM unnest($2::uuid[]) WITH ORDINALITY t(id,n)`, [r.id,photos])
      const { rows: [saved] } = await db.query('SELECT revision FROM reviews WHERE id=$1', [r.id])
      await recordChange(db, { ...actor, action, entity: 'reviews', entityId: r.id, newRevision: saved.revision, fields: [] })
    }
  })
  console.log({ imported: pending.length, photosVerified: pending.reduce((n,p) => n+p.photos.length,0),
    matchedSources: sources.length, unmatchedSources: state.sources.length-sources.length })
} finally {
  await pool.end()
  await rm(tmpDir, { recursive: true, force: true })
}
