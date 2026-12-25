// Reviewed fixture for the restored Stage 7 demo only. Never resolve associations by title or slug.
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { databaseConfig } from '../dist/config.js'
import { createPool, transaction } from '../dist/db/pool.js'
import { demoPrefix } from './price-import.mjs'

const contour = '42ebfe3e-54d8-4c43-87e3-fbe32e53e909'
const trichology = 'cd5b3982-4642-48c2-8e60-b261bdf95a3d'
const directions = [
  'e358b959-f7cd-48a1-b25f-e676e2b5fdaa', // injections
  '3e6bbc90-df7c-4a02-a97d-830574cde2c3', // hardware
  '139efca1-0a8a-4375-bd69-c074f0c2410e', // aesthetics
  'f55b0a80-7216-47a7-9659-ee53891d7daa', // acne
  '06e2a068-731b-496b-bdb6-a665c58c35ec', // lesions
  trichology,
  '8cbd5d0c-9490-41a4-ae75-677075e2dcdf', // body
  'ccb880b1-1095-41b2-b1bc-622ce6a74c2c', // hair removal
  '8b98de40-5597-409f-a153-0c8a11eef9b7', // SPA
]
const category = n => demoPrefix + 'category:' + n
const assignments = new Map([
  [contour, [category(239)]],
  [directions[2], [category(1251), 'service:cleansing', 'service:epigenetics', category(2147)]],
  [trichology, [category(943)]],
])

const config = databaseConfig(process.env)
assert.ok(process.env.TEST_ISOLATED === 'yes' && process.env.NODE_ENV !== 'production'
  && config.host === '127.0.0.1' && config.port === 55707 && config.database === 'goddess')
const pool = createPool(config)
try {
  await transaction(pool, async db => {
    await db.query('LOCK TABLE services,service_price_categories,price_categories IN SHARE ROW EXCLUSIVE MODE')
    assert.ok((await db.query("SELECT FROM admin_audit WHERE action='prices.demo' LIMIT 1")).rowCount)
    if ((await db.query("SELECT FROM admin_audit WHERE action='menu.demo' LIMIT 1")).rowCount) {
      console.log('Demo already configured')
      return
    }
    assert.equal((await db.query('SELECT FROM services')).rowCount, 24)
    assert.equal((await db.query('SELECT FROM price_items')).rowCount, 476)
    const update = await db.query(`UPDATE services SET menu_position=n-1,
      catalogue_position=CASE WHEN services.id=$2 AND catalogue_position=2 THEN 3 ELSE catalogue_position END
      FROM unnest($1::uuid[]) WITH ORDINALITY t(service_id,n)
      WHERE services.id=t.service_id AND menu_position IS NULL AND status='published'`, [directions, trichology])
    assert.equal(update.rowCount, directions.length)
    await db.query(`INSERT INTO services(id,slug,title,category_id,position,slug_locked,status,published_at,catalogue_position)
      VALUES ($1,$1::uuid::text,'Контурная пластика','68d17f70-0460-41c7-997a-52277bb8c814',25,true,'published',now(),2)`, [contour])
    for (const [service, keys] of assignments) {
      const links = await db.query(`INSERT INTO service_price_categories(service_id,category_id,position)
        SELECT $1,id,n-1 FROM unnest($2::text[]) WITH ORDINALITY t(key,n)
        JOIN price_categories ON source_key=key WHERE status='published'
        AND NOT EXISTS (SELECT FROM service_price_categories WHERE service_id=$1)`, [service, keys])
      assert.equal(links.rowCount, keys.length)
    }
    await db.query(`INSERT INTO admin_audit(actor,request_id,action,entity,entity_id,new_revision,changes)
      SELECT 'system',$1,'menu.demo','services',id,revision,
      '{"fields":["menuPosition","cataloguePosition","priceCategoryIds"]}'::jsonb
      FROM services WHERE id=ANY($2::uuid[])`, [randomUUID(), [...directions, contour]])
    console.log('9 menu entries, 4 slides, 1 additional demo page')
  })
} finally { await pool.end() }
