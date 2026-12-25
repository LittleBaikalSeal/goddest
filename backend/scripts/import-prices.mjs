import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { demoPrefix, pricePlan } from './price-import.mjs'

const plan = pricePlan()
if (import.meta.main) {
  const args = process.argv.slice(2)
  assert.ok(args.length <= 1 && (!args.length || ['--preview', '--apply-demo'].includes(args[0])),
    'Usage: node scripts/import-prices.mjs [--preview | --apply-demo]')
  console.log(JSON.stringify(plan.summary))
  if (args.length) await run(args[0] === '--apply-demo')
}

// Match the complete post-migration baseline, not just the six pages that
// receive demo links. Category order and parentage are about to be replaced.
export function checkInitialCatalogue(categories, services, placements) {
  const initial = plan.items.filter(item => item.key.startsWith('service:'))
  assert.ok(placements.length === initial.length && initial.every(({ key }, position) =>
    placements.some(row => row.source_key === key && row.placement_position === position)),
  'Unexpected initial placement order')
  const slugs = [
    'skin-diagnostics', 'hair-removal', 'massage-ulyanovsk', 'aesthetics', 'spa', 'acne',
    'injections', 'hardware', 'skin-lesion-removal', 'trichology', 'body-contouring',
    ...initial.map(item => item.key.slice('service:'.length)),
  ]
  const actual = new Set(services.map(service => service.slug))
  assert.ok(services.length === 24 && actual.size === 24 && slugs.every(slug => actual.has(slug)),
    'Service addresses differ from the 24 reviewed pages')
  const roots = [
    ['service:consultations', 'Консультации'],
    ['service:epigenetics', 'Эпигенетика'],
    ['service:cleansing', 'Чистка лица'],
  ]
  assert.equal(categories.length, roots.length)
  for (const [position, [key, title]] of roots.entries()) {
    const category = categories.find(c => c.source_key === key)
    assert.ok(category && category.status === 'published' && category.title === title
      && category.parent_id === null && category.position === position, 'Unexpected initial category ' + key)
  }
}

async function run(apply) {
  const { databaseConfig } = await import('../dist/config.js')
  const { createPool, transaction } = await import('../dist/db/pool.js')
  const { schemaReady } = await import('../dist/db/schema.js')
  const config = databaseConfig(process.env)
  if (apply) {
    assert.ok(process.env.TEST_ISOLATED === 'yes' && process.env.NODE_ENV !== 'production')
    assert.ok(config.host === '127.0.0.1' && [55707, 55708].includes(config.port)
      && config.database === 'goddess', 'Demo only. Check the isolated PostgreSQL endpoint.')
  }
  const pool = createPool(config)
  try {
    assert.ok(await schemaReady(pool), 'Run migrations first')
    const result = await transaction(pool, async db => {
      if (apply) {
        await db.query('LOCK TABLE services,price_categories,price_items,price_item_categories,price_item_options,service_price_items,service_price_categories IN SHARE ROW EXCLUSIVE MODE')
      } else {
        await db.query('SET TRANSACTION READ ONLY')
      }
      const state = await preview(db)
      if (apply && !state.summary.alreadyImported) await populate(db, state)
      return state.summary
    })
    console.log(JSON.stringify({ apply, ...result }))
  } finally { await pool.end() }
}

async function preview(db) {
  const { rows: categories } = await db.query('SELECT id,source_key,status,title,parent_id,position FROM price_categories')
  const { rows: items } = await db.query(`SELECT i.id,i.source_key,i.status,i.medical_code,i.price_kind,pc.position AS placement_position,
    o.amount::float8 AS amount,o.old_amount::float8 AS previous,c.source_key AS category
    FROM price_items i LEFT JOIN price_item_options o ON i.id=o.price_item_id
    LEFT JOIN price_item_categories pc ON i.id=pc.price_item_id LEFT JOIN price_categories c ON pc.category_id=c.id`)
  const done = await db.query("SELECT FROM admin_audit WHERE action IN ('prices.demo','local.merge72') LIMIT 1")
  if (done.rowCount) {
    const keys = new Set(items.map(item => item.source_key))
    return { summary: { alreadyImported: true, create: 0,
      missingSinceImport: plan.items.filter(item => !keys.has(item.key)).length } }
  }
  const { rows: services } = await db.query('SELECT id,slug FROM services')
  const existing = new Map(items.map(item => [item.source_key, item.id]))
  const categoryIds = new Map(categories.map(c => [c.source_key, c.id]))
  const serviceIds = new Map(services.map(s => [s.slug, s.id]))
  if (services.length || items.length || categories.length) {
    checkInitialCatalogue(categories, services, items)
    assert.ok(items.length === 13 && existing.size === 13,
      'Expected an empty installation or a clean restored copy after stage 7 migrations')
    for (const row of items) {
      const expected = plan.items.find(a => a.key === row.source_key && !a.key.startsWith(demoPrefix))
      assert.ok(expected && row.status === 'published' && row.category === expected.placements[0].category)
      assert.equal(row.medical_code, expected.medicalCode)
      assert.equal(row.price_kind, expected.priceKind)
      assert.equal(row.amount, expected.options[0]?.amount ?? null)
      // Keep the separately confirmed crossed-out price from the current site.
      assert.equal(row.previous, expected.position === 214 ? 850000 : null)
    }
    const links = await db.query(`SELECT FROM service_price_items l JOIN services s ON s.id=l.service_id
      JOIN price_items p ON p.id=l.price_item_id WHERE p.source_key='service:'||s.slug`)
    assert.equal(links.rowCount, 13)
    assert.equal((await db.query('SELECT FROM service_price_items')).rowCount, 13)
    assert.equal((await db.query('SELECT FROM service_price_categories')).rowCount, 0)
  }
  return { categoryIds, existing, serviceIds, summary: { alreadyImported: false,
    create: plan.items.length - existing.size, reuse: existing.size, newCategories: plan.categories.length - categories.length,
    serviceSelections: services.length ? plan.links.map(link => link.slug) : [] } }
}

async function populate(db, { categoryIds, existing, serviceIds }) {
  const { savePrice } = await import('../dist/features/prices/write.js')
  const requestId = randomUUID()
  for (const { key, title, position, parent } of plan.categories) {
    const id = categoryIds.get(key) ?? randomUUID()
    const parentId = parent ? categoryIds.get(parent) : null
    assert.notEqual(parentId, undefined)
    await savePrice(db, 'price-categories', id, { title, position, parentId }, !categoryIds.has(key))
    if (!categoryIds.has(key)) {
      await db.query("UPDATE price_categories SET source_key=$2,status='published',published_at=now() WHERE id=$1", [id, key])
    }
    categoryIds.set(key, id)
  }
  for (const { key, placements, ...item } of plan.items) {
    if (existing.has(key)) {
      await db.query('UPDATE price_item_categories SET position=$2 WHERE price_item_id=$1', [existing.get(key), item.position])
      continue
    }
    const id = randomUUID()
    await savePrice(db, 'price-items', id, { ...item,
      placements: placements.map(({ category, position }) => ({ categoryId: categoryIds.get(category), position })) }, true)
    await db.query("UPDATE price_items SET source_key=$2,status='published',published_at=now() WHERE id=$1", [id, key])
    existing.set(key, id)
  }
  if (serviceIds.size) {
    for (const link of plan.links) {
      const id = serviceIds.get(link.slug)
      await db.query(`INSERT INTO service_price_categories(service_id,category_id,position)
        SELECT $1,id,n-1 FROM unnest($2::uuid[]) WITH ORDINALITY t(id,n)`,
      [id, link.categories.map(key => categoryIds.get(key))])
      await db.query(`INSERT INTO service_price_items(service_id,price_item_id,position)
        SELECT $1,id,n-1 FROM unnest($2::uuid[]) WITH ORDINALITY t(id,n)`, [id, link.items.map(key => existing.get(key))])
    }
  }
  await db.query(`INSERT INTO admin_audit(actor,request_id,action,entity,entity_id,new_revision,changes)
    SELECT 'system',$1::uuid,'prices.demo','price_categories',id,revision,'{"fields":["parentId","position","title","status"]}'::jsonb FROM price_categories
    UNION ALL SELECT 'system',$1::uuid,'prices.demo','price_items',id,revision,'{"fields":["placements","options","title","status"]}'::jsonb FROM price_items
    UNION ALL SELECT 'system',$1::uuid,'prices.demo','services',id,revision,'{"fields":["priceCategoryIds","priceItemIds"]}'::jsonb FROM services
    WHERE slug=ANY($2::text[])`, [requestId, plan.links.map(link => link.slug)])
}
