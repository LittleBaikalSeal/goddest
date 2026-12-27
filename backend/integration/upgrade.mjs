// Run only against an empty, disposable database using the migrator role.
import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { Client } from 'pg'
import { runner } from 'node-pg-migrate'
import { databaseConfig } from '../dist/config.js'
import { checksums, migrationsDir, schemaReady } from '../dist/db/schema.js'

assert.equal(process.env.TEST_ISOLATED, 'yes')
const db = new Client(databaseConfig(process.env,'migrator'))
const migrate = () => promisify(execFile)(process.execPath, ['dist/ops/migrate.js'])
const failedWith = code => error => {
  assert.equal(error.code,1)
  assert.equal(error.stderr,'')
  const rows = error.stdout.trim().split('\n').map(line=>JSON.parse(line))
  const failures = rows.filter(row=>row.event==='migration.failed')
  assert.deepEqual(failures.map(row=>[row.level,row.code]),[[60,code]])
  assert.doesNotMatch(error.stdout,/SELECT |UPDATE |[0-9a-f]{8}-[0-9a-f-]{27}/i)
  return true
}
const legacy = count => runner({
  dbClient: db, dir: migrationsDir, migrationsTable: 'pgmigrations', direction: 'up', count, singleTransaction: true,
})
await db.connect()
try {
  assert.equal((await db.query("SELECT FROM pg_tables WHERE schemaname='public'")).rowCount,0)
  await legacy(3)
  const { rows: [service] } = await db.query(`
    WITH category AS (INSERT INTO service_categories(title,slug) VALUES ('Test','test') RETURNING id)
    INSERT INTO services(category_id,kind,title,slug,status,published_at,price_mode)
    SELECT id,'consultation','Old','old','published',now(),'primary' FROM category RETURNING id`)
  await legacy(1)
  await assert.rejects(migrate, failedWith('MISSING_PRIMARY_PRICE'))
  assert.equal((await db.query('SELECT FROM pgmigrations')).rowCount,4)
  await db.query(`WITH price AS (INSERT INTO price_items(title,price_kind,amount) VALUES ('Old','fixed',123) RETURNING id)
    INSERT INTO service_price_items(service_id,price_item_id,is_primary) SELECT $1,id,true FROM price`,[service.id])
  // Upgrade a populated stage 2, using the original five migration files.
  await db.query("SELECT set_config('goddess.migrations',$1,false)", [JSON.stringify(checksums)])
  await legacy(1)
  await db.query(`INSERT INTO media_assets(state,object_key,kind,mime,bytes,width,height,sha256)
    VALUES ('ready','originals/legacy','image','image/webp',100,10,10,decode(repeat('02',32),'hex'))`)
  await migrate()
  await migrate()
  const old = await db.query("SELECT upload_expires_at,upload_confirmed_at,upload_etag FROM media_assets WHERE object_key='originals/legacy'")
  assert.deepEqual(old.rows,[{upload_expires_at:null,upload_confirmed_at:null,upload_etag:null}])
  await db.query(`INSERT INTO media_assets(state,object_key,kind,mime,bytes,width,height,sha256)
    SELECT state,'originals/second',kind,mime,bytes,width,height,sha256 FROM media_assets WHERE object_key='originals/legacy'`)
  assert.equal(await schemaReady(db),true)
  assert.equal((await db.query('SELECT FROM services WHERE id=$1 AND amount=123',[service.id])).rowCount,1)
  await db.query("UPDATE pgmigrations SET checksum=repeat('0',64) WHERE id=1")
  assert.equal(await schemaReady(db),false)
  await assert.rejects(migrate,failedWith('MIGRATION_CHECKSUM'))
  console.log('Legacy rejection, repair, repeated migration and checksum rejection OK')
} finally {
  await db.end()
}
