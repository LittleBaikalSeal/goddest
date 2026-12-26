// Local, checksum-pinned import. Build backend first. Default runs a full rollback.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash, randomUUID } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { isDeepStrictEqual } from 'node:util'
import { databaseConfig } from '../dist/config.js'
import { recordChanges } from '../dist/db/audit.js'
import { createPool, transaction } from '../dist/db/pool.js'
import { schemaReady } from '../dist/db/schema.js'
import { readPrices } from '../dist/features/prices/read.js'
import { priceItem, savePrice } from '../dist/features/prices/write.js'
import { groups, categoryKey, mainKey, skipped, version } from './customer/mapping.mjs'
import { rates } from './customer/rates.mjs'
import { orderRetained } from './customer/order.mjs'
import { catalogue } from './customer/catalogue.mjs'

const config = databaseConfig(process.env)
assert.equal(process.env.NODE_ENV,'development')
assert.equal(process.env.DEV_PAUSE_MEDIA_CLEANUP,'1')
assert.equal(config.host,'127.0.0.1')
assert.equal(config.database,'goddess')
assert([55532,55540].includes(Number(config.port)))
assert([undefined,'--apply'].includes(process.argv[2]))
const apply = process.argv[2] === '--apply'
const dry = new Error('dry run')
const source = JSON.parse(execFileSync('python3',[fileURLToPath(new URL('./customer/sources.py',import.meta.url))]))
const plan = rates(source.sheets)
const pool = createPool(config)
const action = 'catalogue.customer20261201'
const requestId = randomUUID()
const tables = ['price_items','price_categories','equipment','services']
const revisions = async db => (await db.query(tables.map(t => 'SELECT id,revision FROM '+t).join(' UNION ALL '))).rows

async function run(db) {
  await db.query(`LOCK TABLE services,equipment,equipment_services,price_categories,price_items,
    price_item_categories,price_item_options,service_price_items,service_price_categories IN SHARE ROW EXCLUSIVE MODE`)
  if ((await db.query('SELECT FROM admin_audit WHERE action=$1 LIMIT 1',[action])).rowCount) {
    const moved = await orderRetained(db)
    console.log('Already imported. Placement changes:',moved)
    if (!apply && moved) throw dry
    return
  }
  // Reject intervening edits between assessment, rehearsal and application.
  const digest = createHash('sha256').update((await revisions(db)).map(r=>r.revision).sort().join()).digest('hex')
  assert.equal(digest,'1ed9776f6b5e8c2a547eb830077a1d6fa9f8a17dc0872245b6277a7bccf9c9e6','Reconcile catalogue revisions first')
  const events = []
  const changes = (entity,row,fields) => events.push({actor:'development',requestId,action,entity,
    entityId:row.id,oldRevision:row.revision,fields})
  async function index(table) {
    return new Map((await db.query('SELECT * FROM '+table)).rows.map(r=>[r.source_key,r]))
  }
  const categories = await index('price_categories')
  const items = await index('price_items')
  const before = new Map((await readPrices(db,true)).items.map(row=>[row.id,row]))
  const category = key => categories.get(categoryKey(key)).id
  const absent = [...items].filter(([key])=>!plan.has(key)&&!skipped.some(n=>mainKey(n)===key))
    .map(([,row])=>[row.id,row.title])
  const counts = {added:0,updated:0,unchanged:0,changedPrices:0,changedDiscounts:0,addedCategories:0}
  const priceChanges = []
  const order = new Map(groups.map(([row,id,title,parent])=>[categoryKey(id),{row,title,parent}]))
  for (const key of categories.keys()) {
    if (!order.has(key)) order.set(key,{row:700+categories.get(key).position})
  }
  for (const [key,{row,title,parent}] of order) {
    const old = categories.get(key)
    const data = {title:title ?? old.title, position:row, parentId:parent ? category(parent) : old?.parent_id ?? null}
    if (old && old.title===data.title && old.position===row && old.parent_id===data.parentId) continue
    const id = old?.id ?? randomUUID()
    await savePrice(db,'price-categories',id,data,!old)
    if (!old) {
      assert(key.startsWith(version))
      await db.query("UPDATE price_categories SET source_key=$2,status='published',published_at=now() WHERE id=$1",[id,key])
      categories.set(key,{id})
      counts.addedCategories++
    }
    changes('price_categories',old ?? {id},Object.keys(data))
  }
  for (const [key,{groups:placements,rows,...rate}] of plan) {
    const old = items.get(key)
    const id = old?.id ?? randomUUID()
    const previous = before.get(id)
    const all = new Map(previous?.placements.map(p=>[p.categoryId,p.position]))
    if (placements.has('couples')) all.delete(category(2559)) // now a child of the same SPA branch
    for (const [group,position] of placements) all.set(category(group),position)
    const data = priceItem.parse({...rate,imageId:old?.image_id ?? null,isNew:old?.is_new ?? false,
      placements:Array.from(all,([categoryId,position])=>({categoryId,position}))})
    if (previous) {
      const price = item => [item.priceKind,...item.options.map(o=>[o.amount,o.amountMax])]
      if (!isDeepStrictEqual(price(previous),price(data))) {
        counts.changedPrices++
        priceChanges.push([rows,id,previous.title,price(previous),price(data)])
      }
      if (previous.options.some(o=>o.oldAmount!==null)) counts.changedDiscounts++
      if (Object.keys(data).every(k=>isDeepStrictEqual(data[k],previous[k]))) {
        counts.unchanged++
        continue
      }
      counts.updated++
    } else {
      assert(key.startsWith(version),key)
      counts.added++
    }
    await savePrice(db,'price-items',id,data,!old)
    if (!old) {
      await db.query("UPDATE price_items SET source_key=$2,status='published',published_at=now() WHERE id=$1",[id,key])
      items.set(key,{id})
    }
    changes('price_items',old ?? {id},Object.keys(data))
  }
  const content = await catalogue(db,source,category,key=>items.get(key).id,changes)
  const after = new Map((await revisions(db)).map(r=>[r.id,r.revision]))
  for (const event of events) event.newRevision = after.get(event.entityId)
  for (const n of skipped) {
    const row = items.get(mainKey(n))
    assert.equal(after.get(row.id),row.revision)
  }
  await recordChanges(db,events)
  counts.reordered = await orderRetained(db)
  await db.query('SET CONSTRAINTS ALL IMMEDIATE')
  const result = await readPrices(db,true)
  assert.equal(result.items.length,before.size+counts.added)
  for (const row of result.items) priceItem.parse(Object.fromEntries(Object.keys(priceItem.shape).map(k=>[k,row[k]])))
  console.log(JSON.stringify({apply,counts,content,absent,priceChanges,events:events.length}))
  if (!apply) throw dry
}
try {
  assert(await schemaReady(pool))
  await transaction(pool,run)
} catch (error) {
  if (error !== dry) throw error
} finally {
  await pool.end()
}
