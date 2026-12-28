// One-off transfer of service pages. See docs/service-pages.md.
import assert from 'node:assert/strict'
import { createHash, randomUUID } from 'node:crypto'
import { mkdir, mkdtemp, readFile, rmdir, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Readable } from 'node:stream'
import { isDeepStrictEqual as same } from 'node:util'
import { Client } from 'minio'
import { databaseConfig, storageConfig } from '../dist/config.js'
import { auditState, recordChange } from '../dist/db/audit.js'
import { createPool, transaction } from '../dist/db/pool.js'
import { schemaReady } from '../dist/db/schema.js'
import { catalogue, save } from '../dist/features/catalogue/store.js'
import { uploadStream } from '../dist/features/media/uploads.js'

const [, , mode, pack, run] = process.argv
assert(['plan','plan-extra','apply','verify','rollback'].includes(mode) && pack && run, 'plan|plan-extra|apply|verify|rollback PACK RUN')
const config = databaseConfig(process.env)
assert(!config.connectionString, 'Используйте PGHOST, PGPORT и PGDATABASE')
const { bucket, ...options } = storageConfig(process.env)
const storage = new Client(options)
const pool = createPool(config)
const tmpDir = await mkdtemp(join(tmpdir(),'service-pages-'))
const hash = data => createHash('sha256').update(data).digest('hex')
const target = hash(JSON.stringify([config.host,config.port,config.database,options.endPoint,options.port,options.useSSL,bucket]))
const planPath = join(run,'plan.json')
const readJson = async path => JSON.parse(await readFile(path,'utf8'))
const backup = id => join(run,id+'.webp')
const bySlug = slug => row => row.slug === slug

// Use stable price sources, never amounts or a search by service title.
const face = 'demo:2026-12-25:category:2147'
const extraPages = ['injections','pdrn']
const groups = {
  consultations: [],
  'botulinum-therapy': ['demo:2026-12-25:category:867'],
  'face-massage': [face],
  'hardware-body-contouring': ['1918','1953','1982'].map(n=>'demo:2026-12-25:section:'+n),
  pdrn: ['customer:2026-12-01:pdrn'],
}

const fields = ['title','position','categoryId','summary','cardTitle','description','details','characteristics',
  'showPrice','medicalCode','priceItemIds','priceCategoryIds','hiddenMenuCategoryIds','specialistIds','equipmentIds',
  'cardImageId','heroImageId','homePosition','cataloguePosition','menuPosition']
const editable = s => Object.fromEntries(fields.map(k=>[k,s[k]]))

async function photoInfo(id) {
  return (await pool.query(`SELECT a.id,a.original_name,a.object_key,a.sha256,v.object_key AS variant,v.sha256 AS digest
    FROM media_assets a JOIN media_variants v ON a.id=v.asset_id WHERE a.id=$1 AND a.state='ready'
    AND v.profile='image' AND v.recipe=1 AND v.mime='image/webp'`,[id])).rows[0]
}

async function download(key, digest) {
  const data = Buffer.concat(await (await storage.getObject(bucket,key)).toArray())
  assert.equal(hash(data),digest.toString('hex'),key)
  return data
}

async function checkPhoto(id, sha) {
  const info = await photoInfo(id)
  assert(info && info.sha256.toString('hex')===sha,'Недоступно изображение '+id)
  await download(info.variant,info.digest)
  return {data:await download(info.object_key,info.sha256),name:info.original_name}
}

async function stage(row, undo, actor) {
  if (undo && !row.original) return null
  const sha = undo ? row.original.sha : row.sha
  const fileName = undo ? row.original.name : 'stage10-'+row.slug+'.webp'
  const bytes = await readFile(undo ? backup(row.id) : join(pack,row.file))
  assert.equal(hash(bytes),sha,row.slug)
  // The catalogue recognises the artwork by original_name. A replacement from the editor must use its own crop.
  const prior = (await pool.query(`SELECT a.id FROM media_assets a JOIN media_variants v ON v.asset_id=a.id
    WHERE a.sha256=$1 AND a.original_name=$2 AND a.state='ready' AND a.uploader_id IS NULL
    AND v.profile='image' AND v.recipe=1 ORDER BY (a.id=$3) DESC,a.created_at LIMIT 1`,
    [Buffer.from(sha,'hex'),fileName,row.old?.heroImageId])).rows[0]
  const id = prior?.id ?? (await uploadStream({pool,storage,bucket,tmpDir},Readable.from([bytes]),actor,
    {purpose:'article',fileName})).assetId
  await checkPhoto(id,sha)
  return id
}

async function inputs(db, pages) {
  const {services,'service-categories':categories} = await catalogue(db,true)
  const prices = (await db.query("SELECT id,source_key FROM price_categories WHERE status='published'")).rows
  const named = (rows,slug) => {
    const row = rows.find(bySlug(slug))
    assert(row?.status==='published',slug)
    return row
  }
  const price = key => {
    const rows = prices.filter(c=>c.source_key===key)
    assert.equal(rows.length,1,key)
    return rows[0].id
  }
  const procedures = named(categories,'procedures')
  const selectedGroups = Object.fromEntries(pages.filter(p=>Object.hasOwn(groups,p.slug))
    .map(p=>[p.slug,groups[p.slug].map(price)]))
  if (pages.every(p=>extraPages.includes(p.slug))) return { services, procedures, groups:selectedGroups }
  const consultation = named(categories,'consultations')
  const visits = services.filter(s=>s.categoryId===consultation.id && s.status==='published' && s.slug!=='consultations')
  const devices = (await db.query("SELECT id,slug FROM equipment WHERE slug IN ('rsl','velashape') ORDER BY position,id")).rows
  assert.equal(devices.length,2)
  const consultations = [...new Set(visits.flatMap(s=>s.priceItemIds))]
  assert(consultations.length)
  return {services,faceId:price(face),consultation,procedures,consultations,
    specialists:[...new Set(visits.flatMap(s=>s.specialistIds))],devices:devices.map(d=>d.id),
    groups:selectedGroups}
}

function additions(s, patch, faceId) {
  const result = editable(s)
  for (const [k,v] of Object.entries(patch)) {
    assert(['description','characteristics','details','title','cardTitle','summary'].includes(k))
    if (k==='details') {
      assert(!v.some(d=>s.details.some(old=>old.title===d.title)),s.slug+' — совпадают заголовки')
      result.details = [...s.details,...v]
    } else {
      assert(!s[k]?.length || same(s[k],v) || (k==='title' && s.slug==='massage-ulyanovsk'),s.slug+' — заполнено '+k)
      result[k] = v
    }
  }
  if (s.slug==='massage-ulyanovsk') {
    assert(s.priceCategoryIds.includes(faceId))
    result.priceCategoryIds = s.priceCategoryIds.filter(id=>id!==faceId)
    result.hiddenMenuCategoryIds = s.hiddenMenuCategoryIds.filter(id=>id!==faceId)
  }
  return result
}

function newService(ctx,slug,patch,position) {
  const visit = slug==='consultations'
  assert(Object.hasOwn(groups,slug) && patch.title)
  return {
    ...patch,position,categoryId:(visit ? ctx.consultation : ctx.procedures).id,
    showPrice:true,medicalCode:'',cardTitle:patch.cardTitle ?? '',priceItemIds:visit ? ctx.consultations : [],
    priceCategoryIds:ctx.groups[slug],hiddenMenuCategoryIds:ctx.groups[slug],
    specialistIds:visit ? ctx.specialists : [],equipmentIds:slug==='hardware-body-contouring' ? ctx.devices : [],
    homePosition:null,cataloguePosition:null,cardImageId:null,heroImageId:null,
  }
}

function checkTitle(services,id,title) {
  const normalize = value => value.trim().replace(/\s+/g,' ').toLowerCase()
  assert(!services.some(s=>s.id!==id && normalize(s.title)===normalize(title)),
    'Уже есть другая услуга с названием '+title)
}

function checkPdrn(ctx) {
  const [category] = ctx.groups.pdrn
  const injections = ctx.services.find(bySlug('injections'))
  assert(injections?.priceCategoryIds.includes(category),'Проверьте связь инъекционной косметологии с PDRN')
  assert(!ctx.services.some(s=>s.menuCategories.some(c=>c.id===category)),
    'В меню уже есть подпункт прайса PDRN')
  assert(!ctx.services.some(s=>s.slug!=='pdrn' && /(?:pdrn|пдрн)/i.test(s.title+' '+s.cardTitle)),
    'В каталоге уже есть другая услуга PDRN или ПДРН')
}

async function plan() {
  const manifest = await readJson(join(pack,'manifest.json'))
  const changes = await readJson(join(pack,'content.json'))
  const slugs = new Set(manifest.map(r=>r.slug))
  assert.equal(slugs.size,manifest.length)
  assert.equal(changes.length,manifest.length)
  const extended = manifest.length===17 && extraPages.every(slug=>slugs.has(slug))
  assert(extended || (mode==='plan' && manifest.length===15 && !extraPages.some(slug=>slugs.has(slug))))
  const pages = mode==='plan-extra' ? manifest.filter(r=>extraPages.includes(r.slug)) : manifest
  const ctx = await transaction(pool,db=>inputs(db,pages),'repeatable read')
  const prerequisites = manifest.filter(r=>!pages.includes(r)).map(r=>r.slug)
  for (const slug of prerequisites) assert(ctx.services.some(bySlug(slug)), 'Сначала нужен полный перенос, отсутствует '+slug)
  if (extended) checkPdrn(ctx)
  let position = Math.max(...ctx.services.map(s=>s.position))
  let menu = Math.max(...ctx.services.map(s=>s.menuPosition ?? -1))
  const rows = []
  for (const {slug,file,sha,previous} of pages) {
    const {slug:match,...patch} = changes.find(bySlug(slug))
    assert.equal(match,slug)
    assert.match(file,/^\d+\.webp$/)
    assert.equal(hash(await readFile(join(pack,file))),sha,file)
    const s = ctx.services.find(bySlug(slug))
    assert.equal(!!s,!!previous,'Проверьте наличие услуги '+slug)
    const id = s?.id ?? randomUUID()
    if (s) {
      assert(s.status==='published' && s.title===previous.title,'Изменилось название или публикация '+slug)
      assert.equal(!!s.heroImageId,!!previous.sha,slug)
    }
    const next = s ? additions(s,patch,ctx.faceId) : newService(ctx,slug,patch,++position)
    if (next.menuPosition==null) next.menuPosition=++menu
    const old = s ? editable(s) : null
    const changed = fields.filter(key=>!s || !same(old[key],next[key]))
    if (changed.includes('title')) checkTitle(ctx.services,id,next.title)
    const row = {slug,id,sha,file,old,next,changed,revision:s?.revision}
    if (s?.heroImageId) {
      const photo = await checkPhoto(s.heroImageId,previous.sha)
      if (previous.sha!==sha) {
        assert.match(photo.name,/^(consultation-pair|stage10-hardware|stage10-injections)\.webp$/)
        await writeFile(backup(id),photo.data,{flag:'wx',mode:0o600})
        row.original = {name:photo.name,sha:previous.sha}
      } else assert(s.composedHero,slug)
    }
    if (s && previous.sha!==sha) changed.push('heroImageId')
    rows.push(row)
    console.log(slug,!s ? 'создать' : changed.join(', ') || 'без изменений',next.menuPosition)
  }
  await writeFile(planPath,JSON.stringify({target,requestId:randomUUID(),prerequisites,rows},null,2),{flag:'wx',mode:0o600})
}

async function guard(db,plan,applied) {
  const ctx = await inputs(db,plan.rows)
  if (!applied) {
    for (const slug of plan.prerequisites ?? []) assert(ctx.services.some(bySlug(slug)), 'Отсутствует услуга '+slug)
  }
  if (plan.rows.some(bySlug('pdrn'))) checkPdrn(ctx)
  const visible = applied ? (await catalogue(db,false)).services : []
  const {rows:events} = await db.query("SELECT entity_id,new_revision FROM admin_audit WHERE request_id=$1 AND entity='services'",[plan.requestId])
  assert.equal(events.length,applied ? plan.rows.filter(r=>r.changed.length).length : 0,'Проверьте состояние переноса')
  for (const r of plan.rows) {
    const s = ctx.services.find(bySlug(r.slug))
    const expected = applied ? r.next : r.old
    if (r.changed.includes('title')) checkTitle(ctx.services,r.id,r.next.title)
    if (!expected) {
      assert(!s && !ctx.services.some(x=>x.id===r.id),r.slug)
      const input = newService(ctx,r.slug,{title:r.next.title},r.next.position)
      for (const k of ['priceItemIds','priceCategoryIds','specialistIds','equipmentIds','categoryId']) assert.deepEqual(input[k],r.next[k])
    } else {
      const revision = applied && r.changed.length ? events.find(e=>e.entity_id===r.id)?.new_revision : r.revision
      assert(s?.id===r.id && s.revision===revision && s.status==='published','Конфликт версий '+r.slug)
      const data = applied && r.changed.includes('heroImageId') && expected.heroImageId===(r.old?.heroImageId ?? null)
        ? {...expected,heroImageId:s.heroImageId} : expected
      assert(same(editable(s),data), 'Изменились поля или связи '+r.slug)
      if (applied) assert(s.composedHero && visible.some(x=>x.id===r.id && x.slug===r.slug && x.menuPosition===r.next.menuPosition),r.slug)
    }
    if (!applied && r.changed.includes('menuPosition')) assert(!ctx.services.some(x=>x.menuPosition===r.next.menuPosition),'Занята позиция меню')
  }
  return ctx.services
}

async function commit(db,plan,actor,undo) {
  await db.query('SELECT id FROM services WHERE id=ANY($1::uuid[]) ORDER BY id FOR UPDATE',[plan.rows.map(r=>r.id)])
  const current = await guard(db,plan,undo)
  for (const row of plan.rows) {
    if (!row.changed.length) continue
    const {id,slug} = row
    const s = current.find(bySlug(slug))
    const before = s && await auditState(db,'services',id)
    const input = undo ? row.old : row.next
    if (undo && input && row.changed.includes('title')) checkTitle(current,id,input.title)
    if (!input) {
      // Article links cascade on delete and may include drafts outside the service editor.
      assert(!(await db.query('SELECT 1 FROM article_services WHERE service_id=$1 LIMIT 1',[id])).rowCount,
        'Услугу связали со статьёй '+slug)
      await db.query('DELETE FROM equipment_services WHERE service_id=$1 AND equipment_id=ANY($2::uuid[])',[id,row.next.equipmentIds])
      await db.query('DELETE FROM services WHERE id=$1',[id])
    } else {
      await save(db,'services',id,input,!s,undefined,slug)
      if (!s) await db.query("UPDATE services SET status='published',published_at=now() WHERE id=$1",[id])
    }
    const {rows:[result]} = await db.query('SELECT revision FROM services WHERE id=$1',[id])
    await recordChange(db,{...actor,before,entity:'services',entityId:id,action:!input?'services.delete':s?'services.update':'services.create',
      oldRevision:s?.revision,newRevision:result?.revision,fields:input ? row.changed : []})
  }
  if (!undo) await guard(db,plan,true)
  else {
    const {services} = await catalogue(db,true)
    for (const r of plan.rows) {
      const s = services.find(bySlug(r.slug))
      assert(r.old ? same(editable(s),r.old) : !s,r.slug)
    }
  }
}

async function transfer(plan) {
  assert.equal(target,plan.target,'Окружение изменилось')
  const undo = mode==='rollback'
  const current = await transaction(pool,db=>guard(db,plan,mode!=='apply'),'repeatable read')
  const actor = {actor:'system',requestId:undo ? randomUUID() : plan.requestId}
  for (const row of plan.rows) {
    if (mode==='verify') await checkPhoto(current.find(bySlug(row.slug)).heroImageId,row.sha)
    else if (row.changed.includes('heroImageId')) {
      const input = undo ? row.old : row.next
      if (input) input.heroImageId = await stage(row,undo,actor)
    }
  }
  if (mode!=='verify') await transaction(pool,db=>commit(db,plan,actor,undo),'serializable')
}

try {
  if (!await schemaReady(pool)) {
    assert(config.host==='127.0.0.1' && config.port===55532 && options.endPoint==='127.0.0.1' && options.port===59001)
    assert(await schemaReady(pool,true))
    const {rows:[last]} = await pool.query('SELECT name FROM pgmigrations ORDER BY id DESC LIMIT 1')
    assert.equal(last.name,'1797465627000-video-editors')
  }
  if (mode==='plan' || mode==='plan-extra') {
    await mkdir(run,{mode:0o700})
    await plan()
  } else await transfer(await readJson(planPath))
  console.log(mode,'OK')
} finally {
  await pool.end()
  await rmdir(tmpDir)
}
