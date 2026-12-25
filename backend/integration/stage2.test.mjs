import assert from 'node:assert/strict'
import { createHash, randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { after, test } from 'node:test'
import { Client } from 'minio'
import { createApp } from '../dist/app.js'
import { databaseConfig, storageConfig } from '../dist/config.js'
import { createPool, transaction } from '../dist/db/pool.js'
import { recordChange } from '../dist/db/audit.js'
import { collectMedia } from '../dist/features/media/cleanup.js'
import { createReadiness } from '../dist/readiness.js'

assert.equal(process.env.TEST_ISOLATED, 'yes', 'Use only in a dedicated Compose project')
const pool = createPool(databaseConfig(process.env))
after(() => pool.end())
const storage = storageConfig(process.env)
const { bucket, ...options } = storage
const s3 = new Client(options)
const id = randomUUID()
const query = (sql, values) => pool.query(sql, values)
const reject = (sql, code = '23514', values) => assert.rejects(query(sql, values), { code })

test('schema, FK coverage, application grants and internal health', async () => {
  const count = await query("SELECT count(*) FROM pg_tables WHERE schemaname='public' AND tablename<>'pgmigrations'")
  assert.equal(Number(count.rows[0].count), 40)
  const priceTables = ['price_categories', 'price_items', 'price_item_categories', 'price_item_options',
    'service_price_categories', 'service_price_items']
  for (const table of priceTables) {
    const { rows: [grants] } = await query(`SELECT
      has_table_privilege($1,'SELECT') AND has_table_privilege($1,'INSERT') AND
      has_table_privilege($1,'UPDATE') AND has_table_privilege($1,'DELETE') AS app,
      has_table_privilege($1,'TRUNCATE') AS truncate,
      has_table_privilege('goddess_backup',$1,'SELECT') AS backup`, [table])
    assert.deepEqual(grants, { app: true, truncate: false, backup: true })
  }
  const missing = await query(`SELECT conname FROM pg_constraint c
    WHERE contype='f' AND connamespace='public'::regnamespace
    AND NOT EXISTS (SELECT FROM pg_index i WHERE i.indrelid=c.conrelid
      AND i.indkey[0]=c.conkey[1] AND i.indpred IS NULL)`)
  assert.deepEqual(missing.rows, [])
  await reject('CREATE TABLE forbidden (x int)', '42501')
  await reject('DELETE FROM admin_audit WHERE false', '42501')
  await reject('UPDATE pgmigrations SET name=name WHERE false', '42501')
  await reject('UPDATE admin_audit SET actor=actor WHERE false', '42501')
  await reject('TRUNCATE admin_audit', '42501')
  const readiness = createReadiness(pool,storage)
  const pending = readiness.check()
  assert.equal(pending,readiness.check())
  assert.equal(await pending,true)
  const app = createApp({ mode: 'development' }, undefined, readiness.check)
  const server = app.listen(0, '127.0.0.1')
  await once(server, 'listening')
  try {
    const url = 'http://127.0.0.1:' + server.address().port
    assert.deepEqual(await (await fetch(url + '/ready')).json(), { status: 'ready' })
    assert.deepEqual(await (await fetch(url + '/health')).json(), { status: 'ok' })
  } finally { server.close(); readiness.close() }
})

test('commit, rollback including audit, and concurrent optimistic edits', async () => {
  const event = { actor: 'telegram', telegramId: '123', requestId: id, entity: 'specializations',
    entityId: id, action: 'create', fields: ['title'] }
  async function create(client) {
    await client.query('INSERT INTO specializations(id,title) VALUES ($1,$2)', [id, id])
    await recordChange(client, event)
  }
  await assert.rejects(transaction(pool, async client => {
    await create(client)
    throw new Error('test rollback')
  }), /test rollback/)
  assert.equal((await query('SELECT FROM admin_audit WHERE request_id=$1', [id])).rowCount, 0)
  await transaction(pool, create)
  assert.equal((await query('SELECT FROM admin_audit WHERE request_id=$1', [id])).rowCount, 1)
  const { revision } = (await query('SELECT revision FROM specializations WHERE id=$1', [id])).rows[0]
  const update = () => transaction(pool, async client => {
    const result = await client.query('UPDATE specializations SET position=position+1 WHERE id=$1 AND revision=$2', [id, revision])
    return result.rowCount
  })
  assert.deepEqual((await Promise.all([update(),update()])).sort(), [0,1])
})

test('service category tree, stable slug and legacy service amounts retained for reconciliation',async()=>{
  const child=randomUUID()
  await query("INSERT INTO service_categories(id,title,slug,status,published_at) VALUES ($1,'Test',$1::uuid::text,'published',now())",[id])
  await query("INSERT INTO service_categories(id,title,slug,parent_id) VALUES ($1,'Test',$1::uuid::text,$2)",[child,id])
  await reject('UPDATE service_categories SET parent_id=$1 WHERE id=$2','23514',[child,id])
  await query("UPDATE service_categories SET status='hidden' WHERE id=$1",[id])
  await reject("UPDATE service_categories SET slug='changed' WHERE id=$1",'23514',[id])
  await query("INSERT INTO services(id,title,slug,category_id,amount) VALUES ($1,'Test',$1::uuid::text,$1,0),($2,'Other',$2::uuid::text,$1,500)",[id,child])
  for(const set of ["amount=-1","amount=9007199254740992","amount=100,old_amount=99","amount=NULL,old_amount=123","details='[{}]'"])
    await reject('UPDATE services SET '+set+' WHERE id=$1','23514',[id])
  const revision=async()=>(await query('SELECT revision FROM services WHERE id=$1',[id])).rows[0].revision
  const initial=await revision()
  await query('UPDATE services SET amount=600 WHERE id=$1',[child])
  await query('DELETE FROM services WHERE id=$1',[child])
  assert.equal(await revision(),initial)
})

test('draft work, protected preview, private bucket and object for restore drill', async () => {
  const photo = randomUUID()
  const service = randomUUID()
  await query("INSERT INTO service_categories(id,title,slug) VALUES ($1,'Test',$1::uuid::text)",[service])
  await query("INSERT INTO services(id,title,slug,category_id) VALUES ($1,'Test',$1::uuid::text,$1)",[service])
  await query("INSERT INTO works(id,title) VALUES ($1,'Draft')", [id])
  await query("INSERT INTO work_services(work_id,service_id) VALUES ($1,$2)",[id,service])
  const publish = "UPDATE works SET category_id=$2,status='published',published_at=now() WHERE id=$1"
  await reject(publish,'23514',[id,service])
  for (const [side, asset] of [['before', id], ['after', photo]]) {
    for (const prefix of ['originals','variants']) {
      const key = prefix + '/' + asset
      const bytes = Buffer.from('backup fixture ' + key)
      const sha = createHash('sha256').update(bytes).digest()
      await s3.putObject(bucket, key, bytes)
      const anonymous = await fetch('http://minio:9000/' + bucket + '/' + key)
      assert.equal(anonymous.status, 403)
      if (prefix === 'originals') {
        await query(`INSERT INTO media_assets(id,object_key,sha256,bytes,kind,state,width,height,mime)
          VALUES ($1,$2,$3,$4,'image','ready',10,7,'image/webp')`,[asset,key,sha,bytes.length])
      } else {
        await query(`INSERT INTO media_variants(asset_id,object_key,sha256,bytes,profile,recipe,width,height,mime)
          VALUES ($1,$2,$3,$4,'work-preview',1,10,7,'image/webp')`,[asset,key,sha,bytes.length])
      }
    }
    await query(`INSERT INTO work_photos(work_id,side,asset_id,preview_recipe,transform)
      VALUES ($1,$2,$3,1,'{"offsetX":0,"offsetY":0,"scale":1,"rotation":0}')`,[id,side,asset])
    if (side==='before') await reject(publish,'23514',[id,service])
  }
  await query(publish,[id,service])
  await reject('DELETE FROM work_photos WHERE work_id=$1','23514',[id])
  await reject('DELETE FROM work_services WHERE work_id=$1','23514',[id])
  await reject('DELETE FROM media_variants WHERE asset_id=$1','23503',[id])
  await reject('DELETE FROM media_assets WHERE id=$1','23503',[id])
  await reject("INSERT INTO videos(title,asset_id) VALUES ('Video',$1)",'23503',[id])
  await reject("UPDATE media_assets SET kind='video',duration_ms=1 WHERE id=$1",'23514',[id])
})

test('reviews without rating, publication constraints, loyalty and scheduling', async () => {
  await query("INSERT INTO reviews(author,body,manual_provider,reviewed_at) VALUES ('Test','Text','manual',now())")
  await reject("INSERT INTO reviews(author,manual_provider,reviewed_at) VALUES ('Test','manual',now())")
  await reject("INSERT INTO reviews(author,body,manual_provider,rating,reviewed_at) VALUES ('Test','Text','manual',6,now())")
  await reject("INSERT INTO loyalty_offers(title,slug,status,published_at) VALUES ('Test','points','published',now())")
  await reject("INSERT INTO promotions(title,slug,starts_at,ends_at) VALUES ('Test','promo',now(),now())")
  await reject("INSERT INTO articles(title,slug,type,summary,status,published_at) VALUES ('Test','post','news','Text','published',now())")
})

test('all media references retain files, including hidden owners and the last of two links', async () => {
  const missing = await query(`SELECT c.conname FROM pg_constraint c
    JOIN pg_attribute a ON a.attrelid=c.conrelid AND a.attnum=c.conkey[1]
    WHERE c.contype='f' AND c.confrelid='media_assets'::regclass
      AND c.conrelid<>'media_variants'::regclass
      AND NOT EXISTS (SELECT FROM pg_trigger t WHERE t.tgrelid=c.conrelid
        AND t.tgname='expiry_'||a.attname AND t.tgfoid='sync_media_expiry()'::regprocedure)`)
  assert.deepEqual(missing.rows, [])
  const asset = await fixture()
  await reject("UPDATE media_assets SET state='deleting' WHERE id=$1",'23514',[asset])
  await query(`INSERT INTO articles(id,title,slug,type,summary,image_id,cover_id,status)
    VALUES ($1,'Title',$1::uuid::text,'article','Text',$1,$1,'hidden')`,[asset])
  await query('UPDATE articles SET image_id=NULL WHERE id=$1',[asset])
  assert.equal((await info(asset)).expires_at, null)
  for (const state of ['deleting','failed']) {
    await reject('UPDATE media_assets SET state=$2 WHERE id=$1','23503',[asset,state])
  }
  await query('DELETE FROM articles WHERE id=$1',[asset])
  assert.ok((await info(asset)).grace)
})

async function info(asset) {
  return (await query(`SELECT state,expires_at,
    expires_at BETWEEN now()+interval '11 hours 59 minutes' AND now()+interval '12 hours 1 minute' AS grace
    FROM media_assets WHERE id=$1`, [asset])).rows[0]
}

async function fixture() {
  const asset = randomUUID()
  const key = 'originals/' + asset
  const bytes = Buffer.from(key)
  await s3.putObject(bucket, key, bytes)
  await query(`INSERT INTO media_assets(id,object_key,sha256,bytes,kind,state,width,height,mime)
    VALUES ($1,$2,$3,$4,'image','ready',1,1,'image/webp')`,
  [asset,key,createHash('sha256').update(bytes).digest(),bytes.length])
  assert.ok((await info(asset)).grace)
  return asset
}

test('attachment and GC serialize both ways, backup excludes physical deletion', async () => {
  const asset = await fixture()
  const attach = "INSERT INTO loyalty_offers(id,title,slug,image_id) VALUES ($1,'Test',$1::uuid::text,$1)"
  const expire = () => query("UPDATE media_assets SET expires_at=now()-interval '1 minute' WHERE id=$1",[asset])
  const mark = "UPDATE media_assets SET state='deleting' WHERE id=$1 AND expires_at<=now()"
  await expire()
  const client = await pool.connect()
  const waitForBlockedWriter = async () => {
    for (let attempt=0; attempt<80; attempt++) {
      const locks = await client.query(`SELECT FROM pg_locks
        WHERE NOT granted AND pg_backend_pid()=ANY(pg_blocking_pids(pid))`)
      if (locks.rowCount) return
      await client.query('SELECT pg_sleep(0.01)')
    }
    assert.fail('Expected a conflicting row lock')
  }
  try {
    await client.query('BEGIN')
    await client.query(attach,[asset])
    const deletion = query(mark,[asset])
    await waitForBlockedWriter()
    await client.query('COMMIT')
    assert.equal((await deletion).rowCount,0)
    assert.equal((await info(asset)).expires_at,null)
    await query('DELETE FROM loyalty_offers WHERE id=$1',[asset])
    await expire()
    await client.query('BEGIN')
    await client.query(mark,[asset])
    const attempt = reject(attach,'23503',[asset])
    await waitForBlockedWriter()
    await client.query('COMMIT')
    await attempt
    await reject("UPDATE media_assets SET state='ready' WHERE id=$1",'23514',[asset])
    await client.query('BEGIN')
    await client.query('SELECT pg_advisory_xact_lock(81020,1)')
    await collectMedia(pool,s3,bucket)
    assert.equal((await info(asset)).state,'deleting')
    await s3.statObject(bucket,'originals/'+asset)
    await client.query('COMMIT')
  } finally {
    await client.query('ROLLBACK')
    client.release()
  }
  await collectMedia(pool,s3,bucket)
  assert.equal(await info(asset),undefined)
  await assert.rejects(s3.statObject(bucket,'originals/'+asset),{code:'NotFound'})
})

test('interruption after variant removal retains keys for backup and retry', async () => {
  const asset = await fixture()
  const key = 'variants/'+asset
  const bytes = Buffer.from(key)
  await s3.putObject(bucket,key,bytes)
  await query(`INSERT INTO media_variants(asset_id,object_key,sha256,bytes,profile,recipe,width,height,mime)
    VALUES ($1,$2,$3,$4,'test',1,1,1,'image/webp')`,[asset,key,createHash('sha256').update(bytes).digest(),bytes.length])
  await query("UPDATE media_assets SET expires_at=now()-interval '1 minute' WHERE id=$1",[asset])
  await collectMedia(pool,{removeObject: async (name,object) => {
    if (object==='originals/'+asset) throw new Error('simulated outage')
    await s3.removeObject(name,object)
  }},bucket)
  assert.equal((await info(asset)).state,'deleting')
  await assert.rejects(s3.statObject(bucket,key),{code:'NotFound'})
  await s3.statObject(bucket,'originals/'+asset)
})

test('deadlock retries the whole transaction, serialization retries are bounded, disconnected clients are replaced', async () => {
  const keys = [randomUUID(),randomUUID()]
  for (const key of keys) await query('INSERT INTO specializations(id,title) VALUES ($1,$1::uuid::text)',[key])
  const barrier = Promise.withResolvers()
  let calls = 0
  const edit = index => transaction(pool, async client => {
    const increment = key => client.query('UPDATE specializations SET position=position+1 WHERE id=$1',[key])
    await increment(keys[index])
    if (++calls===2) barrier.resolve()
    await barrier.promise
    await increment(keys[1-index])
  })
  await Promise.all([edit(0),edit(1)])
  assert.equal(calls,3)
  assert.deepEqual((await query('SELECT position FROM specializations WHERE id=ANY($1)',[keys])).rows,
    [{position:2},{position:2}])
  let attempts = 0
  await assert.rejects(transaction(pool,async client => {
    attempts++
    await client.query("DO $$ BEGIN RAISE serialization_failure; END $$")
  }),{code:'40001'})
  assert.equal(attempts,3)
  await assert.rejects(transaction(pool,client => client.query('SELECT pg_terminate_backend(pg_backend_pid())')))
  assert.equal((await query('SELECT 1')).rowCount,1)
})
