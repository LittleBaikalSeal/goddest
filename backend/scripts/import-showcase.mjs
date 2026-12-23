// Run locally after importing specialists. Only bind assets to an empty catalogue.
import assert from 'node:assert/strict'
import { createHash, randomUUID } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { mkdtemp, readFile, rmdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Client } from 'minio'
import { databaseConfig, storageConfig } from '../dist/config.js'
import { recordChange } from '../dist/db/audit.js'
import { createPool, transaction } from '../dist/db/pool.js'
import { schemaReady } from '../dist/db/schema.js'
import { uploadStream } from '../dist/features/media/uploads.js'

const doctor = 'c8df93f1-8680-4614-ba8b-ae848d681d5e'
const productNames = [
  'Крем-флюид для лица',
  'Очищающее эпигенетическое молочко для лица',
  'Пенка-мусс для умывания с пребиотиками',
  'Эпигенетический тоник с пребиотиками и микроэлементами',
]
const pool = createPool(databaseConfig(process.env))
const { bucket, ...config } = storageConfig(process.env)
const storage = new Client(config)
const audit = { actor: 'system', requestId: randomUUID() }

// Reuse committed uploads after a failed binding transaction, never private user files.
async function image(fileName, tmpDir) {
  const path = new URL('../../frontend/src/features/about/assets/' + fileName, import.meta.url)
  const hash = createHash('sha256').update(await readFile(path)).digest()
  const { rows: [existing] } = await pool.query(`SELECT a.id FROM media_assets a JOIN media_variants v ON a.id=v.asset_id
    WHERE a.sha256=$1 AND a.state='ready' AND a.uploader_id IS NULL AND v.profile='image' AND v.recipe=1
    ORDER BY a.created_at LIMIT 1`, [hash])
  if (existing) return existing.id
  const upload = await uploadStream({ pool, storage, bucket, tmpDir }, createReadStream(path),
    { actor: 'development', requestId: audit.requestId }, { purpose: 'card', fileName })
  return upload.assetId
}

async function checkEmpty(db) {
  const { rows: [row] } = await db.query(`SELECT revision FROM specialists
    WHERE id=$1 AND surname='Якубовская' AND given='Марьям Маратовна'`, [doctor])
  assert.ok(row, 'Сначала перенесите специалистов и проверьте ФИО')
  assert.equal((await db.query('SELECT FROM products LIMIT 1')).rowCount, 0)
  assert.equal((await db.query('SELECT FROM specialist_diplomas WHERE specialist_id=$1', [doctor])).rowCount, 0)
  return row.revision
}

async function importShowcase(db, tmpDir) {
  assert.ok(await schemaReady(pool))
  await db.query("SELECT pg_advisory_lock(hashtext('showcase.import'))")
  if ((await db.query("SELECT FROM admin_audit WHERE action='showcase.import' LIMIT 1")).rowCount) {
    console.log('Импорт уже выполнен. Без изменений.')
    return
  }
  const revision = await checkEmpty(db)
  const products = []
  const diplomas = []
  for (const [i, title] of productNames.entries())
    products.push({ title, asset: await image('product-' + (i + 1) + '.webp', tmpDir) })
  for (const i of [3, 4, 5, 1, 2]) diplomas.push(await image('diploma-' + i + '.webp', tmpDir))
  await transaction(pool, async client => {
    await client.query('LOCK TABLE products IN SHARE ROW EXCLUSIVE MODE')
    await client.query('SELECT FROM specialists WHERE id=$1 FOR UPDATE', [doctor])
    assert.equal(await checkEmpty(client), revision, 'Профиль изменился во время переноса')
    for (const [position, { title, asset }] of products.entries()) {
      const { rows: [row] } = await client.query(`INSERT INTO products(title,image_id,position,status)
        VALUES ($1,$2,$3,'published') RETURNING id,revision`, [title, asset, position])
      await recordChange(client, { ...audit, action: 'product.import', entity: 'product', entityId: row.id,
        newRevision: row.revision, fields: ['title', 'imageId', 'position', 'status'] })
    }
    for (const [position, id] of diplomas.entries())
      await client.query('INSERT INTO specialist_diplomas(specialist_id,asset_id,position) VALUES ($1,$2,$3)', [doctor, id, position])
    const { rows: [saved] } = await client.query('SELECT revision FROM specialists WHERE id=$1', [doctor])
    await recordChange(client, { ...audit, action: 'showcase.import', entity: 'specialist', entityId: doctor,
      oldRevision: revision, newRevision: saved.revision, fields: ['diplomaIds'] })
  })
  console.log('Товаров добавлено', products.length, 'дипломов', diplomas.length)
}

const tmpDir = await mkdtemp(join(tmpdir(), 'showcase-'))
try {
  const client = await pool.connect()
  try { await importShowcase(client, tmpDir) } finally { client.release(true) }
} finally {
  await pool.end()
  await rmdir(tmpDir)
}
