import assert from 'node:assert/strict'
import { Client } from 'pg'
import { Client as Minio } from 'minio'
import { databaseConfig, storageConfig } from '../dist/config.js'

assert.equal(process.env.TEST_ISOLATED,'yes')
const db = new Client(databaseConfig(process.env,'backup'))
await db.connect()
try {
  // Check real grants independently of the read-only session default.
  await db.query('SET default_transaction_read_only=off')
  await db.query('SELECT FROM media_assets LIMIT 1')
  for (const sql of ['DELETE FROM media_assets WHERE false', 'CREATE TABLE forbidden (x int)',
    'UPDATE pgmigrations SET name=name WHERE false', 'SET ROLE goddess_migrator']) {
    await assert.rejects(db.query(sql),{code:'42501'})
  }
} finally {
  await db.end()
}
const { bucket,...options } = storageConfig(process.env)
const s3 = new Minio(options)
await assert.rejects(s3.putObject(bucket,'originals/forbidden',Buffer.from('x')),{code:'AccessDenied'})
await assert.rejects(s3.removeObject(bucket,'variants/forbidden'),{code:'AccessDenied'})
await assert.rejects(s3.getBucketPolicy(bucket),{code:'AccessDenied'})
assert.ok((await s3.listBuckets()).every(b => b.name===bucket))
console.log('Backup grants OK')
