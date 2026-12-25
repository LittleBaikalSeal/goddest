// Node 24, after the specialist import. Never overwrite subsequent editorial changes.
import assert from 'node:assert/strict'
import { createHash, randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { registerHooks } from 'node:module'
import { Client } from 'minio'
import { databaseConfig, storageConfig } from '../dist/config.js'
import { createPool, transaction } from '../dist/db/pool.js'
import { recordChange } from '../dist/db/audit.js'
import { schemaReady } from '../dist/db/schema.js'
import { initialPricePageIds, initialPricingSql } from '../migrations/1797465619000-service-pricing.mjs'
import { renderImage, maxImageBytes } from '../dist/features/media/images.js'
import { save, tables, catalogue } from '../dist/features/catalogue/store.js'
import { initialServiceContent } from './import-service-content.mjs'
import {
  consultations,
  consultationSlugs,
  consultationCode,
  acnePrices,
} from '../../frontend/src/features/prices/data.ts'
import { acneDetail } from '../../frontend/src/features/services/acneDetail.ts'

const hooks = registerHooks({
  load(url, ctx, next) {
    return url.endsWith('.webp')
      ? { format: 'module', shortCircuit: true, source: 'export default ' + JSON.stringify(url) }
      : next(url, ctx)
  },
})
const { serviceDetails, consultationInfo } = await import('../../frontend/src/features/services/detailData.ts')
const { categories, consultations: cards } = await import('../../frontend/src/features/services/data.ts')
const { catalogueSlides } = await import('../../frontend/src/features/services/catalogueSlides.ts')
hooks.deregister()
const pair = new URL('../../frontend/src/features/services/assets/consultation-pair.webp', import.meta.url).href
const trichologyDetail = new URL('../../frontend/src/features/services/assets/trichology-detail.webp', import.meta.url).href
const pool = createPool(databaseConfig(process.env))
const { bucket, ...config } = storageConfig(process.env)
const storage = new Client(config)
const audit = { actor: 'system', requestId: randomUUID() }
const rows = [],
  images = new Map()
const digest = (b) => createHash('sha256').update(b).digest()
// Same verified initial catalogue as migration 1797465614000. An empty
// installation receives services only after that migration has run.
const equipmentServices = {
  'velashape': ['hardware', 'body-contouring'],
  'aroma': ['spa'],
  'candela-single': ['hair-removal'],
  'cortexil': ['injections', 'acne'],
  'rsl': ['hardware', 'body-contouring'],
  'spa': ['spa', 'hardware'],
  'spectrum': ['hardware'],
  'inmode': ['hardware', 'acne'],
  'pacer': ['hair-removal'],
}

async function linkEquipment(db) {
  for (const [slug, services] of Object.entries(equipmentServices)) {
    const { rows: [machine] } = await db.query('SELECT id,revision FROM equipment WHERE slug=$1 FOR UPDATE', [slug])
    const links = await db.query(`INSERT INTO equipment_services(equipment_id, service_id)
      SELECT $1,id FROM services WHERE slug=ANY($2::text[])`, [machine.id, services])
    assert.equal(links.rowCount, services.length, slug)
    const { rows: [updated] } = await db.query('SELECT revision FROM equipment WHERE id=$1', [machine.id])
    await recordChange(db, { ...audit, action: 'equipment.import', entity: 'equipment', entityId: machine.id,
      oldRevision: machine.revision, newRevision: updated.revision, fields: ['services'] })
  }
}

function asset(src) {
  if (!src) return null
  if (!images.has(src)) images.set(src, randomUUID())
  return images.get(src)
}
function add(key, slug, data, id = randomUUID()) {
  rows.push({ key, id, slug: slug || id, data })
  return id
}
function groups(key, titles) {
  return [...titles, 'Процедуры'].map((title, position) =>
    add(key, position === 0 ? 'consultations' : position === titles.length ? 'procedures' : 'section-' + position, {
      title,
      position,
      parentId: null,
    }),
  )
}
function cents(value) {
  if (!value) return null
  assert.match(value, /^\d+( \d{3})* ₽$/)
  return Number(value.replaceAll(' ', '').slice(0, -1)) * 100
}
async function check(key, sha) {
  const hash = createHash('sha256')
  for await (const chunk of await storage.getObject(bucket, key)) hash.update(chunk)
  assert.deepEqual(hash.digest(), sha)
}
async function requireEmptyCatalogue(db) {
  for (const table of [...Object.values(tables), 'price_categories', 'price_items'])
    assert.equal((await db.query('SELECT FROM ' + table + ' LIMIT 1')).rowCount, 0, table)
}

// Verify the source amounts and final references before committing. A second
// invocation never overwrites later editorial changes.
async function checkInitialCatalogue(db) {
  const data = await catalogue(db, true)
  const prices = await db.query(`SELECT l.service_id, p.source_key,
      o.amount::float8 AS amount, o.old_amount::float8 AS previous
    FROM service_price_items l JOIN price_items p ON p.id=l.price_item_id
    LEFT JOIN price_item_options o ON o.price_item_id=p.id`)
  assert.equal(prices.rowCount, 13)
  assert.equal(data.services.filter(s => s.homePosition !== null).length, 5)
  assert.equal(data.services.filter(s => s.cataloguePosition !== null).length, 3)
  for (const { key, id, slug, data: expected } of rows) {
    const row = data[key].find((r) => r.id === id)
    assert.equal(row.status, 'published')
    for (const field in expected) {
      if (field !== 'oldAmount') assert.deepEqual(row[field], expected[field], field)
    }
    if ('amount' in expected) {
      const price = prices.rows.find(p => p.service_id === id)
      assert.equal(price.source_key, 'service:' + slug)
      assert.equal(price.amount, expected.amount)
      assert.equal(price.previous, expected.oldAmount)
    } else if (key === 'services') {
      assert.equal(row.amount, null)
    }
    await recordChange(db, {
      ...audit,
      action: tables[key] + '.import',
      entity: tables[key],
      entityId: id,
      newRevision: row.revision,
      fields: Object.keys(key === 'services' ? serviceFields(expected) : expected),
    })
  }
}

function serviceFields({ amount, oldAmount, ...fields }) {
  return {
    ...fields,
    showPrice: true,
    homePosition: null,
    cataloguePosition: null,
    priceItemIds: [],
    priceCategoryIds: [],
    equipmentIds: [],
  }
}

try {
  assert.ok(await schemaReady(pool), 'Проверьте миграции каталога')
  const existing = await pool.query("SELECT FROM admin_audit WHERE action='services.import' LIMIT 1")
  if (!existing.rowCount && !process.argv.includes('--verify')) {
    await requireEmptyCatalogue(pool)
    const people = (await pool.query('SELECT id,surname,given FROM specialists')).rows
    function doctor(surname, initials) {
      const match = people.filter(
        (p) =>
          p.surname === surname &&
          p.given
            .split(' ')
            .map((t) => t[0])
            .join('') === initials,
      )
      assert.equal(match.length, 1, surname)
      return match[0].id
    }
    const yak = doctor('Якубовская', 'ММ')
    const specialists = {
      integrative: [yak],
      'online-integrative': [yak],
      'initial-yakubovskaya': [yak],
      'follow-up-yakubovskaya': [yak],
      expert: [doctor('Бизяева', 'ДВ'), doctor('Красноярская', 'ЮС')],
    }
    const groupsList = groups('service-categories', categories)
    for (const [position, slug] of consultationSlugs.entries()) {
      const [title, amount, medicalCode = consultationCode] = consultations[position]
      add('services', slug, {
        title,
        position,
        medicalCode,
        amount: cents(amount),
        oldAmount: null,
        categoryId: groupsList[0],
        cardTitle: position === 0 ? catalogueSlides[0].title : '',
        summary: '',
        description: '',
        cardImageId: position === 0 ? asset(catalogueSlides[1].artwork[0].image) : null,
        heroImageId: asset(pair),
        details: consultationInfo.map(([title, text]) => ({ title, paragraphs: [text] })),
        specialistIds: specialists[slug] ?? [],
      })
    }
    for (const [i, [title, amount, medicalCode, old]] of acnePrices.slice(1).entries()) {
      add('services', null, {
        title,
        position: 20 + i,
        medicalCode,
        amount: cents(amount),
        oldAmount: cents(old),
        categoryId: groupsList.at(-1),
        cardTitle: '',
        summary: '',
        description: '',
        cardImageId: null,
        heroImageId: asset(pair),
        specialistIds: [],
        details: [],
      }, initialPricePageIds[i])
    }
    const home = ['skin-diagnostics', 'hair-removal', 'massage-ulyanovsk', 'hair-removal', 'aesthetics', 'spa']
    const procedures = { ...serviceDetails, 'skin-diagnostics': cards[0], 'massage-ulyanovsk': cards[2] }
    let order = 0
    for (const [slug, p] of Object.entries(procedures)) {
      const card = cards[home.indexOf(slug)]
      const slide = catalogueSlides.find((s) => s.href === '/services/' + slug)
      const hero = slug === 'acne' ? slide.artwork[0].image : slug === 'trichology' ? trichologyDetail : pair
      order += slug === 'acne' ? 3 : 1
      add('services', slug, {
        title: p.title,
        position: card ? home.indexOf(slug) : 10 + order,
        categoryId: groupsList.at(-1),
        medicalCode: '',
        cardTitle: slide?.title ?? '',
        summary: card?.description ?? slide?.description ?? '',
        ...initialServiceContent(slug, p.title),
        cardImageId: asset(card?.image ?? slide?.artwork[0].image),
        heroImageId: asset(hero),
        specialistIds: [],
        details: slug === 'acne' ? acneDetail : [],
      })
    }
    const files = []
    for (const [url, id] of images) {
      const path = fileURLToPath(url)
      const bytes = await readFile(path)
      assert.ok(bytes.length <= maxImageBytes)
      const { width, height, variants } = await renderImage(path, 'card')
      const original = 'originals/' + id + '/source'
      const outputs = variants.map(v => ({ ...v, key: 'variants/' + id + '/' + v.profile + '/1.webp' }))
      for (const { key, data } of [{ key: original, data: bytes }, ...outputs]) {
        await storage.putObject(bucket, key, data, data.length, { 'Content-Type': 'image/webp', 'If-None-Match': '*' })
        await check(key, digest(data))
      }
      files.push({ id, path, width, height, bytes, original, outputs })
    }
    await transaction(pool, async (db) => {
      await db.query('LOCK TABLE services,service_categories,price_categories,price_items IN SHARE ROW EXCLUSIVE MODE')
      await requireEmptyCatalogue(db)
      for (const f of files) {
        const { id, path, width, height, bytes, original, outputs } = f
        await db.query(
          `INSERT INTO media_assets(id,bytes,sha256,width,height,object_key,original_name,kind,state,mime,requested_profiles)
          VALUES ($1,$2,$3,$4,$5,$6,$7,'image','ready','image/webp',$8)`,
          [id, bytes.length, digest(bytes), width, height, original, path.split('/').pop(), outputs.map(v => v.profile)],
        )
        for (const { data, info, key, profile } of outputs) {
          await db.query(
            `INSERT INTO media_variants(asset_id,bytes,sha256,width,height,object_key,profile,recipe,mime)
            VALUES ($1,$2,$3,$4,$5,$6,$7,1,'image/webp')`,
            [id, data.length, digest(data), info.width, info.height, key, profile],
          )
        }
      }
      for (const { key, id, slug, data } of rows) {
        await save(db, key, id, key === 'services' ? serviceFields(data) : data, true, undefined, slug)
        const entity = tables[key]
        await db.query('UPDATE ' + entity + " SET status='published',published_at=now() WHERE id=$1", [id])
      }
      await linkEquipment(db)
      await db.query(initialPricingSql(false))
      await checkInitialCatalogue(db)
    })
  }
  const data = await transaction(pool, (db) => catalogue(db, true), 'repeatable read')
  const media =
    await pool.query(`SELECT a.object_key,a.sha256,v.object_key AS variant,v.sha256 AS digest,
      'thumb'=ANY(a.requested_profiles) AS expects_thumb,t.object_key AS thumb,t.sha256 AS thumb_digest FROM media_assets a
    JOIN media_variants v ON v.asset_id=a.id AND v.profile='image' AND v.recipe=1
    LEFT JOIN media_variants t ON t.asset_id=a.id AND t.profile='thumb' AND t.recipe=1
    WHERE EXISTS (SELECT FROM services WHERE a.id IN (card_image_id,hero_image_id))`)
  for (const f of media.rows) {
    await check(f.object_key, f.sha256)
    await check(f.variant, f.digest)
    if (f.expects_thumb) assert.ok(f.thumb)
    if (f.thumb) await check(f.thumb, f.thumb_digest)
  }
  assert.ok(data.services.length && media.rowCount)
  console.log(
    Object.fromEntries(Object.entries(data).map(([k, v]) => [k, v.length])),
    media.rowCount,
    'verified images',
  )
} finally {
  await pool.end()
}
