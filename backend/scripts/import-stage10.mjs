// Reviewed snapshot for the local catalogue. Usage and checks in docs/stage10.md.
import assert from 'node:assert/strict'
import { createHash, randomUUID } from 'node:crypto'
import { mkdtemp, readFile, rmdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Readable } from 'node:stream'
import { Client } from 'minio'
import { databaseConfig, storageConfig } from '../dist/config.js'
import { recordChange } from '../dist/db/audit.js'
import { createPool, transaction } from '../dist/db/pool.js'
import { schemaReady } from '../dist/db/schema.js'
import { uploadStream } from '../dist/features/media/uploads.js'
import { initialServiceContent } from './import-service-content.mjs'
import { services } from './stage10/content.mjs'

const write = process.argv[2] === '--apply'
const dbConfig = databaseConfig(process.env)
const { bucket, ...storageOptions } = storageConfig(process.env)
assert.equal(process.env.NODE_ENV, 'development')
assert.equal(process.env.DEV_PAUSE_MEDIA_CLEANUP, '1')
assert.equal(dbConfig.host, '127.0.0.1')
assert.equal(storageOptions.endPoint, '127.0.0.1')
assert.equal(dbConfig.database, 'goddess')
const pool = createPool(dbConfig)
const storage = new Client(storageOptions)
const tmpDir = await mkdtemp(join(tmpdir(),'stage10-'))
const actor = { actor: 'development', requestId: randomUUID() }
const action = 'services.stage10'
let uploads = 0

async function hero(slug) {
  const fileName = 'stage10-' + slug + '.webp'
  const bytes = await readFile(new URL('./stage10/'+slug+'.webp',import.meta.url))
  const sha = createHash('sha256').update(bytes).digest()
  const existing = await pool.query(`SELECT a.id FROM media_assets a JOIN media_variants v ON a.id=v.asset_id
    WHERE a.original_name=$1 AND a.sha256=$2 AND a.state='ready' AND a.uploader_id IS NULL
      AND v.profile='image' AND v.recipe=1 ORDER BY a.created_at LIMIT 1`, [fileName,sha])
  if (existing.rowCount) return existing.rows[0].id
  uploads++
  if (!write) return
  return (await uploadStream({pool,storage,bucket,tmpDir}, Readable.from([bytes]),actor,
    {purpose:'article',fileName})).assetId
}

async function linkRemovalPrices(db) {
  const { rows:[service] } = await db.query("SELECT id,revision FROM services WHERE slug='skin-lesion-removal' FOR UPDATE")
  const linked = await db.query("SELECT FROM admin_audit WHERE action='services.stage10Price' AND entity_id=$1",[service.id])
  if (linked.rowCount) return
  const { rows } = await db.query(`SELECT c.id,i.title,i.medical_code,i.price_kind,o.amount
    FROM price_categories c JOIN price_item_categories p ON p.category_id=c.id
    JOIN price_items i ON i.id=p.price_item_id JOIN price_item_options o ON i.id=o.price_item_id
    WHERE c.title='Удаление новообразований' AND c.status='published' AND i.status='published'
    ORDER BY p.position FOR SHARE`)
  assert.deepEqual(rows.map(r => [r.title,r.medical_code,r.price_kind,Number(r.amount)]), [
    ['Удаление новообразований на лице','А24.01.004','from',110000],
    ['Удаление новообразований на теле','А24.01.004','from',55000],
    ['Удаление новообразований на веках','А24.01.004','from',150000],
    ['Гистологическое исследование','А24.01.004','fixed',305000],
  ])
  assert.equal(new Set(rows.map(r => r.id)).size,1)
  const existing = await db.query(`SELECT FROM service_price_categories WHERE service_id=$1
    UNION ALL SELECT FROM service_price_items WHERE service_id=$1`,[service.id])
  assert.equal(existing.rowCount,0,'Проверьте изменившиеся связи прайса')
  console.log('Подтверждён раздел удаления новообразований',rows.length)
  if (!write) return
  await db.query('INSERT INTO service_price_categories(service_id,category_id,show_in_menu) VALUES($1,$2,false)',[service.id,rows[0].id])
  const result = await db.query('UPDATE services SET show_price=true WHERE id=$1 RETURNING revision',[service.id])
  await recordChange(db,{...actor,action:'services.stage10Price',entity:'services',entityId:service.id,
    oldRevision:service.revision,newRevision:result.rows[0].revision,fields:['priceCategoryIds','showPrice']})
}

try {
  assert(await schemaReady(pool))
  const changes = []
  for (const [slug,content] of Object.entries(services)) {
    const { rows:[row] } = await pool.query(`SELECT s.*,a.original_name,a.uploader_id,
      EXISTS(SELECT FROM admin_audit WHERE action=$2 AND entity_id=s.id) AS imported
      FROM services s LEFT JOIN media_assets a ON a.id=s.hero_image_id WHERE s.slug=$1`,[slug,action])
    if (row?.imported) continue
    if (content.title) {
      assert(!row, 'Проверьте существующую страницу ' + slug)
      const same = await pool.query('SELECT FROM services WHERE lower(title)=lower($1)',[content.title])
      assert(!same.rowCount,'Проверьте совпадение названий')
      changes.push({slug,title:content.title,image:await hero(slug)})
      continue
    }
    assert(row,slug)
    const original = initialServiceContent(slug,row.title)
    const replace = row.uploader_id == null &&
      ['consultation-pair.webp','acne-treatment.webp','trichology-detail.webp'].includes(row.original_name)
    const summary = !row.summary || row.summary === 'Ваш личный оазис красоты и гармонии' ? content.summary : row.summary
    const details = row.details.length ? row.details : content.details
    assert(details?.length,slug)
    changes.push({slug,row,summary,details,description:row.description || original.description,
      characteristics:row.characteristics.length ? row.characteristics : original.characteristics,
      image:replace ? await hero(slug) : row.hero_image_id})
  }
  await transaction(pool, async db => {
    if (!write) return linkRemovalPrices(db)
    for (const change of changes) {
      const { row,slug,image } = change
      const result = row ? await db.query(`UPDATE services SET hero_image_id=$3,summary=$4,details=$5,
        description=$6,characteristics=$7 WHERE id=$1 AND revision=$2 RETURNING id,revision`,
      [row.id,row.revision,image,change.summary,JSON.stringify(change.details),change.description,
        JSON.stringify(change.characteristics)]) : await db.query(`INSERT INTO services
        (slug,title,hero_image_id,category_id,position,status,published_at,slug_locked,show_price)
        SELECT $1,$2,$3,id,(SELECT max(position)+1 FROM services),'published',now(),true,false
        FROM service_categories WHERE slug='procedures' AND status='published' RETURNING id,revision`,
      [slug,change.title,image])
      assert.equal(result.rowCount,1,'Проверьте категорию или версию услуги '+slug)
      const updated = result.rows[0]
      await recordChange(db,{...actor,action,entity:'services',entityId:updated.id,
        oldRevision:row?.revision,newRevision:updated.revision,
        fields:row ? ['heroImageId','summary','details','description','characteristics'] : ['title','heroImageId','status','slug']})
    }
    await linkRemovalPrices(db)
  })
  console.log({write,uploads,services:changes.map(item=>item.slug)})
} finally {
  await pool.end()
  await rmdir(tmpDir)
}
