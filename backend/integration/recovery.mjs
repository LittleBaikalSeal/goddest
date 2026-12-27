// Run on a restored copy of the stage2 fixtures, before the site starts.
import assert from 'node:assert/strict'
import { Client } from 'minio'
import { databaseConfig, storageConfig } from '../dist/config.js'
import { createPool } from '../dist/db/pool.js'
import { processVideo } from '../dist/features/media/video.js'
import { prepareTemp } from '../dist/features/media/files.js'
import { collectMedia } from '../dist/features/media/cleanup.js'
import { createReadiness } from '../dist/readiness.js'

assert.equal(process.env.TEST_ISOLATED, 'yes')
const db = createPool(databaseConfig(process.env))
const storage = storageConfig(process.env)
const { bucket, ...options } = storage
const s3 = new Client(options)
const readiness = createReadiness(db,storage)
try {
  assert.equal(await readiness.check(),true)
  const deleted = await db.query(`SELECT a.id,a.object_key AS original,v.object_key AS variant
    FROM media_assets a JOIN media_variants v ON a.id=v.asset_id WHERE a.state='deleting' AND v.profile='test'`)
  assert.ok(deleted.rowCount)
  for (const { id,original,variant } of deleted.rows) {
    for (const key of [original,variant]) await assert.rejects(s3.statObject(bucket,key),{code:'NotFound'})
    await db.query("UPDATE media_assets SET next_attempt_at=now() WHERE id=$1",[id])
  }
  await collectMedia(db,s3,bucket)
  await collectMedia(db,s3,bucket)
  for (const { id } of deleted.rows) {
    assert.equal((await db.query('SELECT FROM media_assets WHERE id=$1',[id])).rowCount,0)
    assert.equal((await db.query('SELECT FROM media_variants WHERE asset_id=$1',[id])).rowCount,0)
  }
  assert.ok((await db.query('SELECT FROM admin_audit')).rowCount)
  const pairs = await db.query(`SELECT work_id,count(*) AS sides FROM work_photos
    JOIN works ON works.id=work_id WHERE status='published' GROUP BY work_id`)
  assert.ok(pairs.rowCount && pairs.rows.every(row => Number(row.sides)===2))
  const { rows:[video] } = await db.query("SELECT id,object_key FROM media_assets WHERE original_name='drill.mp4' AND state='processing'")
  assert.ok(video)
  await db.query('UPDATE media_assets SET next_attempt_at=now() WHERE id=$1',[video.id])
  await s3.statObject(bucket,video.object_key)
  const tmpDir = '/tmp/recovery-media'
  await prepareTemp(tmpDir)
  await processVideo({pool:db,storage:s3,bucket,tmpDir},new AbortController().signal)
  assert.equal((await db.query("SELECT state FROM media_assets WHERE id=$1",[video.id])).rows[0].state,'ready')
  console.log('Restored queued video converted successfully')
  console.log('Recovery, retry, audit and published pairs OK')
} finally {
  readiness.close()
  await db.end()
}
