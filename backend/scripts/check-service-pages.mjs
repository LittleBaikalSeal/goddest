// Read-only verification. Compare the same logical records including archived
// pages before, after and after rollback without exporting any personal data.
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
import { Client } from 'pg'
import { databaseConfig } from '../dist/config.js'

const client = new Client(databaseConfig(process.env,'migrator'))
const query = async sql => (await client.query(sql)).rows
const fingerprint = rows => createHash('sha256').update(JSON.stringify(rows)).digest('hex')
await client.connect()
try {
  await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY')
  await client.query("SET LOCAL TIME ZONE 'UTC'")
  const [{normalized}] = await query("SELECT to_regclass('public.retired_services') IS NOT NULL AS normalized")
  const pages = await query('SELECT to_jsonb(s) AS page FROM services s')
  const prices = await query('SELECT * FROM service_price_items')
  const people = await query('SELECT * FROM service_specialists')
  if (normalized) {
    const retired = await query('SELECT * FROM retired_services')
    const links = await query('SELECT * FROM service_redirects')
    const staff = await query('SELECT * FROM price_item_specialists')
    const expected = []
    assert.equal(links.length,retired.length)
    for (const {page,price_link,people: assignments} of retired) {
      const redirect = links.find(link=>link.slug===page.slug)
      assert.equal(redirect?.price_item_id,price_link.price_item_id,page.slug)
      const target = pages.find(row=>row.page.id===redirect.service_id)?.page
      assert(target && target.status==='published',page.slug)
      if (page.catalogue_position!==null) {
        assert.equal(target.catalogue_position,page.catalogue_position)
        assert.equal(target.catalogue_price_item_id,price_link.price_item_id)
        assert.equal(target.catalogue_title,page.card_title || page.title)
        assert.equal(target.catalogue_image_id,page.hero_image_id)
        target.catalogue_position=null
      }
      for (const {specialist_id,position} of assignments)
        expected.push({price_item_id:price_link.price_item_id,specialist_id,position})
      pages.push({page})
      prices.push(price_link)
      people.push(...assignments)
    }
    const compare = (a,b) => a.price_item_id.localeCompare(b.price_item_id) || a.position-b.position
    assert.deepEqual(staff.sort(compare),expected.sort(compare))
    const invalid = await query(`SELECT FROM retired_service_media r LEFT JOIN media_assets a ON a.id=r.asset_id
      WHERE a.state IS DISTINCT FROM 'ready' OR NOT media_in_use(r.asset_id)`)
    assert.equal(invalid.length,0)
    const themes = await query(`SELECT id,title,position FROM service_categories
      EXCEPT SELECT id,title,position FROM work_categories`)
    assert.equal(themes.length,0)
    console.error('Checked retired pages, redirects and specialist links',retired.length,links.length,staff.length)
  }
  function report(name, rows) {
    const canonical = rows.map(row=>JSON.stringify(row,Object.keys(row).sort())).sort()
    console.log(name,rows.length,fingerprint(canonical))
  }
  // SQL JSONB gives stable nested key ordering. Revisions and timestamps
  // on restored rows advance deliberately, invalidating stale open editors.
  const content = pages.map(({page})=>{
    const {revision,updated_at,legacy_category_id,catalogue_price_item_id,catalogue_image_id,catalogue_title,...rest}=page
    return JSON.stringify({...rest,category_id:legacy_category_id ?? rest.category_id},
      (_,v)=>v && typeof v==='object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a],[b])=>a.localeCompare(b))) : v)
  })
  console.log('services+archive',pages.length,fingerprint(content.sort()))
  report('service_price_items',prices)
  report('service_specialists',people)
  for (const table of [
    'service_categories','service_price_categories','price_categories','price_items','price_item_categories','price_item_options',
    'work_services','work_specialists','works','work_photos','reviews','review_services','review_specialists','review_media',
    'specialists','equipment_services','article_services','promotion_services','videos','service_videos','equipment_videos',
    'media_assets','media_variants',
  ]) {
    const rows = await query(`SELECT encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') AS digest FROM ${table} t`)
    report(table,rows)
  }
} finally {
  await client.query('ROLLBACK')
  await client.end()
}
