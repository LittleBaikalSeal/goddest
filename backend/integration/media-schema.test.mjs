import assert from 'node:assert/strict'
import { createHash, randomUUID } from 'node:crypto'
import { Client as Minio } from 'minio'
import test from 'node:test'
import { Client } from 'pg'
import { databaseConfig, storageConfig } from '../dist/config.js'

assert.equal(process.env.TEST_ISOLATED, 'yes')
test('grant, COPY intent, confirmation, independent hashes and immutable outputs', async () => {
  const db = new Client(databaseConfig(process.env))
  await db.connect()
  const id = randomUUID()
  const query = sql => db.query(sql,[id])
  async function reject(sql,code = '23514') {
    await db.query('SAVEPOINT invalid')
    await assert.rejects(query(sql),{ code })
    await db.query('ROLLBACK TO invalid')
  }
  try {
    await db.query('BEGIN')
    const grant = `INSERT INTO media_assets(id,kind,state,requested_profiles,object_key,upload_expires_at)
      VALUES ($1,'image','uploading','{thumb}','originals/'||$1::uuid::text||'/source',clock_timestamp()+interval '5 min')`
    await reject(grant.replace('+interval','-interval'))
    const row = (await query(grant+' RETURNING expires_at')).rows[0]
    assert.equal(row.expires_at,null)
    const confirm = "UPDATE media_assets SET upload_confirmed_at=clock_timestamp(),next_attempt_at=now() WHERE id=$1"
    const processFile = "UPDATE media_assets SET state='processing',mime='image/webp',sha256=decode(repeat('01',32),'hex') WHERE id=$1"
    await reject(confirm)
    await query("UPDATE media_assets SET upload_etag='first',bytes=20 WHERE id=$1")
    await reject("UPDATE media_assets SET upload_etag='other' WHERE id=$1")
    await reject(processFile)
    await query(confirm)
    await reject("UPDATE media_assets SET upload_confirmed_at=NULL WHERE id=$1")
    await reject("UPDATE media_assets SET state='deleting' WHERE id=$1")
    await reject("UPDATE media_assets SET state='processing' WHERE id=$1")
    await query(processFile)
    const ready = "UPDATE media_assets SET state='ready',width=10,height=10 WHERE id=$1"
    await reject(ready)
    await query(`INSERT INTO media_variants(asset_id,profile,recipe,object_key,mime,bytes,sha256,width,height)
      VALUES ($1,'thumb',1,'variants/'||$1::uuid::text||'/thumb/1.webp','image/webp',20,decode(repeat('01',32),'hex'),10,10)`)
    await query(ready)
    await reject("UPDATE media_assets SET requested_profiles='{other}' WHERE id=$1")
    await reject("UPDATE media_variants SET bytes=30 WHERE asset_id=$1")
    await reject("DELETE FROM media_variants WHERE asset_id=$1",'23503')
    await reject("UPDATE media_assets SET state='deleting' WHERE id=$1")
    const other = randomUUID()
    await db.query(`INSERT INTO media_assets(id,kind,state,object_key,mime,bytes,sha256,width,height)
      SELECT $2,kind,state,'originals/'||$2::uuid::text||'/source',mime,bytes,sha256,width,height
      FROM media_assets WHERE id=$1`, [id,other])
    await query("UPDATE media_assets SET expires_at=now() WHERE id=$1")
    await query("UPDATE media_assets SET state='deleting' WHERE id=$1")
    await query('DELETE FROM media_assets WHERE id=$1')
    assert.equal((await query('SELECT FROM media_variants WHERE asset_id=$1')).rowCount,0)
    assert.equal((await db.query('SELECT FROM media_assets WHERE id=$1',[other])).rowCount,1)
    await query(grant)
    await query("UPDATE media_assets SET state='deleting' WHERE id=$1")
  } finally {
    await db.query('ROLLBACK')
    await db.end()
  }
})

test('two independent backup fixtures can have the same digest', async () => {
  const { bucket, ...options } = storageConfig(process.env)
  const s3 = new Minio(options)
  const db = new Client(databaseConfig(process.env))
  await db.connect()
  try {
    const bytes = Buffer.from('archive fixture ' + randomUUID())
    const hash = createHash('sha256').update(bytes).digest()
    for (const id of [randomUUID(),randomUUID()]) {
      const key = 'originals/'+id+'/source'
      await s3.putObject(bucket,key,bytes)
      await db.query(`INSERT INTO media_assets(id,object_key,sha256,bytes,kind,state,width,height,mime)
        VALUES ($1,$2,$3,$4,'image','ready',1,1,'image/webp')`,[id,key,hash,bytes.length])
    }
  } finally { await db.end() }
})
