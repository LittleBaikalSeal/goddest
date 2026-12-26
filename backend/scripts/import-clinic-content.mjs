// Operator-only local transfer. No fetching, deletion or background jobs.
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
import { uploadStream } from '../dist/features/media/uploads.js'
import { saveLinks } from '../dist/features/reviews/store.js'

const root = process.argv[2]
const write = process.argv[3] === '--apply'
assert.equal(process.env.NODE_ENV,'development')
assert.equal(process.env.DEV_PAUSE_MEDIA_CLEANUP,'1')
const input = JSON.parse(await readFile(join(root,'manifest.json')))
const hash = data => createHash('sha256').update(data).digest()
const pool = createPool(databaseConfig(process.env))
const {bucket,...config} = storageConfig(process.env)
const storage = new Client(config)
const tmpDir = await mkdtemp(join(tmpdir(),'clinic-'))
const actor = { actor:'development', requestId:randomUUID() }
const stats = {uploads:0,documents:0,reviews:0,pending:0,duplicates:0}
const distinct = list => [...new Set(list)]
const sections = [
  ['massazh/spa/','spa'], ['massazh/','massage-ulyanovsk'],
  ['inekczionnaya-kosmetologiya/konturnaya-plastika/','42ebfe3e-54d8-4c43-87e3-fbe32e53e909'],
  ['inekczionnaya-kosmetologiya/','injections'], ['esteticheskaya-kosmetologiya/','aesthetics'],
  ['lechenie-akne/','acne'], ['apparatnaya-kosmetologiya/','hardware'],
  ['udalenie-novoobrazovanij/','skin-lesion-removal'], ['lazernaya-epilyatsiya/','hair-removal'],
  ['korrekciya-figury/','body-contouring'],
]

async function upload(file) {
  assert.match(file,/^[a-f0-9]{64}\.webp$/)
  const bytes = await readFile(join(root,file))
  const sha = hash(bytes)
  assert.equal(sha.toString('hex')+'.webp',file)
  const existing = (await pool.query(`SELECT a.id FROM media_assets a JOIN media_variants v ON v.asset_id=a.id
    WHERE a.sha256=$1 AND a.state='ready' AND a.uploader_id IS NULL AND v.profile='image' AND v.recipe=1
    ORDER BY a.created_at LIMIT 1`,[sha])).rows[0]
  if (existing) return existing.id
  stats.uploads++
  if (!write) return null
  return (await uploadStream({pool,storage,bucket,tmpDir},Readable.from([bytes]),actor,
    {purpose:'article',fileName:file})).assetId
}

async function audit(db,entity,id,fields) {
  const {rows:[row]} = await db.query('SELECT revision FROM '+entity+' WHERE id=$1',[id])
  await recordChange(db,{...actor,action:'clinic.import',entity,entityId:id,newRevision:row.revision,fields})
}

const prepared = new Map()
async function transfer(db) {
  await db.query('SELECT pg_advisory_xact_lock(82722026)')
  for (const p of input.people) assert.equal((await db.query(
    'SELECT FROM specialists WHERE id=$1 AND surname=$2 AND given=$3 FOR UPDATE',[p.id,p.surname,p.given])).rowCount,1)
  const touched = new Set()
  for (const {file,owner} of input.documents) {
    assert.ok(input.people.some(p=>p.id===owner))
    const id = prepared.get(file)
    if (!write) continue
    const saved = await db.query(`INSERT INTO specialist_diplomas(specialist_id,asset_id,position)
      SELECT $1,$2,coalesce(max(position)+1,0) FROM specialist_diplomas WHERE specialist_id=$1
      ON CONFLICT(specialist_id,asset_id) DO NOTHING`,[owner,id])
    if (saved.rowCount) { stats.documents++; touched.add(owner) }
  }
  for(const id of touched) await audit(db,'specialists',id,['diplomaIds'])
  const services = new Map((await db.query('SELECT slug,id FROM services')).rows.map(s=>[s.slug,s.id]))
  for(const {author,date,body,rating,people,paths} of input.reviews) {
    assert.ok(body && (rating===5 || rating===null))
    assert.match(date,/^\d{4}-\d{2}-\d{2}$/)
    const key = hash(JSON.stringify([author,date,body]))
    if ((await db.query(`SELECT FROM reviews WHERE clinic_key=$1 OR (author=$2 AND body=$3
      AND (reviewed_at AT TIME ZONE 'UTC')::date=$4::date AND demo_key IS NULL)`,[key,author,body,date])).rowCount) {
      stats.duplicates++
      continue
    }
    const serviceIds = distinct(paths.map(path=>services.get(sections.find(([prefix])=>path.startsWith(prefix))?.[1])))
    assert.ok(serviceIds.every(Boolean))
    stats.reviews++
    if (!rating) stats.pending++
    if (!write) continue
    const {rows:[{id}]} = await db.query(`INSERT INTO reviews(author,body,reviewed_at,manual_provider,rating,status,published_at,clinic_key)
      VALUES($1,$2,$3::date::timestamp AT TIME ZONE 'UTC','manual',$4,$5,CASE WHEN $5='published' THEN now() END,$6)
      RETURNING id`,[author || "Без подписи",body,date,rating,rating?'published':'pending',key])
    await saveLinks(db,id,{serviceIds,specialistIds:distinct(people)})
    await audit(db,'reviews',id,['clinic_key','rating','serviceIds','specialistIds'])
  }
  if (input.revixan) {
    const {rows:[offer]} = await db.query("SELECT id,image_id FROM promotions WHERE slug='machine' AND title=$1 FOR UPDATE",
      ['Фотодинамическая терапия Ревиксан (1 сеанс)'])
    if (offer?.image_id===input.revixan.original) {
      const file = prepared.get(input.revixan.file)
      if (write) {
        await db.query('UPDATE promotions SET image_id=$2 WHERE id=$1',[offer.id,file])
        await audit(db,'promotions',offer.id,['imageId'])
      }
    }
  }
}
try {
  const files = input.documents.map(item => item.file)
  if (input.revixan) files.push(input.revixan.file)
  for (const file of distinct(files)) prepared.set(file,await upload(file))
  await transaction(pool,transfer)
  console.log(write?'Applied':'Preview',stats)
} catch (error) {
  console.error(error.code || error.name, error.constraint ?? '', error.stack?.split('\n').filter(s=>s.includes('import-clinic-content.mjs')).slice(-2))
  process.exitCode = 1
} finally {
  await pool.end()
  await rmdir(tmpDir)
}
