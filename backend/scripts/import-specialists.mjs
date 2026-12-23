// Run from backend with Node 24, after the branch import and before opening the editor.
import assert from 'node:assert/strict'
import { createHash, randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { registerHooks } from 'node:module'
import { Client } from 'minio'
import { databaseConfig, storageConfig } from '../dist/config.js'
import { createPool, transaction } from '../dist/db/pool.js'
import { schemaReady } from '../dist/db/schema.js'
import { recordChange } from '../dist/db/audit.js'
import { openImage, maxImageBytes } from '../dist/features/media/images.js'
import { person, readPeople, savePerson } from '../dist/features/specialists/store.js'
import { catalogue } from '../../frontend/src/features/specialists/catalogue.ts'

// Read the same profile module as the portrait editor. Resolve Vite image imports to filenames.
const hooks = registerHooks({
  load(url, context, next) {
    if (!url.endsWith('.webp')) return next(url,context)
    return { format:'module', shortCircuit:true, source:'export default '+JSON.stringify(url) }
  },
})
const { specialistProfiles } = await import('../../frontend/src/features/specialists/profiles.ts')
hooks.deregister()
assert.equal(specialistProfiles.length,15)
// New databases run the schema migrations before the initial content import.
// Use the same frozen clinic snapshot as 1797465613000-specialists.sql.
const source = new URL('../../docs/acceptance-2026-12-23/specialists.csv',import.meta.url)
const snapshot = (await readFile(source,'utf8')).trim().split(/\r?\n/).slice(1).map(line => line.split(';'))
function practice(id,profile) {
  const match = snapshot.filter(row=>row[1]===id)
  assert.equal(match.length,1)
  const [name,,experience,,,,,,url] = match[0]
  assert.ok([profile.surname+' '+profile.given,profile.given+' '+profile.surname].includes(name))
  if (experience==='-') return {practiceStartYear:null,practiceSource:null}
  assert.match(experience,/^\d+ (год|года|лет)$/)
  const years = Number.parseInt(experience,10)
  return {practiceStartYear:2026-years,practiceSource:url+' · 23.12.2026 · расчёт по стажу '+years}
}

const pool = createPool(databaseConfig(process.env))
const {bucket,...config} = storageConfig(process.env)
const storage = new Client(config)
const audit = {actor:'system',requestId:randomUUID()}
async function checkObject(key,expected) {
  const hash = createHash('sha256')
  for await (const chunk of await storage.getObject(bucket,key)) hash.update(chunk)
  assert.deepEqual(hash.digest(),expected)
}

try {
  assert.ok(await schemaReady(pool))
  const { rows:[branch] } = await pool.query("SELECT id FROM branches WHERE slug='ablukova'")
  assert.ok(branch,'Сначала перенесите филиал Аблукова')
  const rows = []
  for (const [position,p] of specialistProfiles.entries()) {
    const card = catalogue[p.surname]
    const bytes = await readFile(new URL(p.photo))
    assert.ok(bytes.length <= maxImageBytes)
    const { image, format, width, height } = await openImage(bytes)
    const m = await image.metadata()
    assert.ok(format === 'webp' && width <= 1440 && !m.orientation && !m.exif && !m.xmp && !m.iptc)
    await image.raw().toBuffer()
    const asset = randomUUID()
    const tags = p.tags ?? card.tags.map(t=>t.label[0].toUpperCase()+t.label.slice(1))
    const {practiceStartYear,practiceSource} = practice(card.id,p)
    const fields = {practiceStartYear,isDoctor:tags.includes('Врач-косметолог'),surname:p.surname,given:p.given,description:card.description,position,
      portraitWidth:p.portraitWidth,faceCenter:p.faceCenter,homePortrait:p.homePortrait ?? null,
      branchIds:[branch.id],videoAssetId:null}
    rows.push({id:card.id,asset,fields,tags,practiceSource,bytes,width,height,
      name:new URL(p.photo).pathname.split('/').pop(),sha:createHash('sha256').update(bytes).digest(),
      original:'originals/'+asset+'/source',variant:'variants/'+asset+'/portrait/1.webp'})
  }
  const done = await pool.query("SELECT FROM admin_audit WHERE action='specialist.import' LIMIT 1")
  if (!done.rowCount && !process.argv.includes('--verify')) {
    assert.equal((await pool.query('SELECT FROM specialists LIMIT 1')).rowCount,0)
    for (const p of rows) {
      for (const key of [p.original,p.variant]) {
        await storage.putObject(bucket,key,p.bytes,p.bytes.length,{'Content-Type':'image/webp'})
        await checkObject(key,p.sha)
      }
    }
    await transaction(pool,async db => {
      await db.query('LOCK TABLE specialists IN SHARE ROW EXCLUSIVE MODE')
      assert.equal((await db.query('SELECT FROM specialists LIMIT 1')).rowCount,0)
      for (const p of rows) {
        const ids = []
        for (const title of p.tags) {
          const { rows:[existing] } = await db.query('SELECT id FROM specializations WHERE lower(btrim(title))=lower($1)',[title])
          if (existing) { ids.push(existing.id); continue }
          const { rows:[created] } = await db.query('INSERT INTO specializations(title) VALUES ($1) RETURNING id,revision',[title])
          await recordChange(db,{...audit,action:'specialization.import',entity:'specialization',
            entityId:created.id,newRevision:created.revision,fields:['title']})
          ids.push(created.id)
        }
        const args = [p.asset,p.bytes.length,p.sha,p.width,p.height]
        await db.query(`INSERT INTO media_assets(id,bytes,sha256,width,height,object_key,original_name,kind,state,mime,requested_profiles)
          VALUES ($1,$2,$3,$4,$5,$6,$7,'image','ready','image/webp',ARRAY['portrait'])`,[...args,p.original,p.name])
        await db.query(`INSERT INTO media_variants(asset_id,bytes,sha256,width,height,object_key,profile,recipe,mime)
          VALUES ($1,$2,$3,$4,$5,$6,'portrait',1,'image/webp')`,[...args,p.variant])
        const data = person.parse({...p.fields,portraitId:p.asset,specializationIds:ids})
        await savePerson(db,p.id,data)
        const { rows:[saved] } = await db.query("UPDATE specialists SET status='published',published_at=now(),practice_source=$2 WHERE id=$1 RETURNING revision",[p.id,p.practiceSource])
        await recordChange(db,{...audit,action:'specialist.import',entity:'specialist',entityId:p.id,
          newRevision:saved.revision,fields:[...Object.keys(data),'status','practiceSource']})
      }
    })
  }
  for (const p of rows) {
    const [saved] = await readPeople(pool,true,p.id)
    assert.equal(saved?.status,'published')
    for (const [key,value] of Object.entries({...p.fields,tags:p.tags,practiceSource:p.practiceSource})) assert.deepEqual(saved[key],value,key)
    const {rows:[asset]} = await pool.query(`SELECT a.object_key AS original,v.object_key AS variant,a.sha256,v.sha256 AS output
      FROM media_assets a JOIN media_variants v ON a.id=v.asset_id WHERE a.id=$1 AND v.profile='portrait' AND v.recipe=1`,[saved.portraitId])
    assert.deepEqual(asset.sha256,p.sha)
    assert.deepEqual(asset.output,p.sha)
    await checkObject(asset.original,p.sha)
    await checkObject(asset.variant,p.sha)
  }
  console.log('Проверены профили, связи и пары файлов:',rows.length)
} finally { await pool.end() }
