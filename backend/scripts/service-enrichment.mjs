// One plan per destination. See docs/service-enrichment.md.
import assert from 'node:assert/strict'
import { createHash, randomUUID } from 'node:crypto'
import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { isDeepStrictEqual as same } from 'node:util'
import { databaseConfig } from '../dist/config.js'
import { auditState, recordChange } from '../dist/db/audit.js'
import { createPool, transaction } from '../dist/db/pool.js'
import { schemaReady } from '../dist/db/schema.js'
import { catalogue } from '../dist/features/catalogue/store.js'
import { readPrices } from '../dist/features/prices/read.js'

const [, , mode, dir] = process.argv
assert(dir && ['plan','apply','verify','rollback','verify-rollback'].includes(mode),
  'plan|apply|verify|rollback|verify-rollback STATE_DIRECTORY')
const file = join(dir,'plan.json')
const config = databaseConfig(process.env)
assert(!config.connectionString, 'Use PGHOST, PGPORT, PGDATABASE and the application role')
const manifest = JSON.parse(await readFile(new URL('./service-enrichment.json',import.meta.url),'utf8'))
const digest = value => createHash('sha256').update(JSON.stringify(value)).digest('hex')
const target = digest([config.host,config.port,config.database,manifest])
const unique = (rows, label) => {
  assert(rows.length === 1, label + ': ожидалась одна запись, найдено ' + rows.length)
  return rows[0]
}

const validText = p => p.trim() && p===p.trim() && p.length<=10000 && !/[\0\p{Cs}]/u.test(p)
const normalize = text => text.trim().toLowerCase().replaceAll('ё','е').replace(/\s+/gu,' ')

async function appendEntries(db, service, details, entries) {
  const rates = await readPrices(db,false,service)
  for (const {title,paragraphs,prices,generalCategory} of entries) {
    const label = service.slug+' / '+title
    assert(validText(title) && title.length<=500 && paragraphs.length && paragraphs.every(validText),label)
    let items = rates.items
    if (generalCategory) {
      const all = await readPrices(db,false)
      const category = unique(all.categories.filter(c=>c.title===generalCategory),generalCategory)
      items = all.items.filter(item=>item.placements.some(p=>p.categoryId===category.id))
    }
    for (const phrase of prices) {
      assert(items.some(item=>item.title.includes(phrase)),label+': нет позиции в прайсе — '+phrase)
    }
    const matches = details.filter(b=>normalize(b.title)===normalize(title))
    if (matches.length) {
      assert(same(unique(matches,label),{title,paragraphs}),label+': пункт уже занят. Нужна ручная сверка')
      continue
    }
    assert(details.length<50 && !details.some(b=>b.paragraphs.some(p=>paragraphs.includes(p))),
      label+': лимит блоков или повтор текста')
    details.push({title,paragraphs})
  }
}

async function additions(db, service, update, people) {
  const {slug} = service
  assert(service.title === update.title && service.status === 'published', slug + ': проверьте название и публикацию')
  const ids = update.specialists.map(({surname,given}) => {
    const person = unique(people.filter(p=>p.surname===surname && p.given===given), surname+' '+given)
    assert(person.status === 'published', surname + ': нет публикации')
    return person.id
  }).filter(id=>!service.specialistIds.includes(id))
  assert(new Set(ids).size === ids.length && service.specialistIds.length + ids.length <= 300)
  const details = structuredClone(service.details)
  for (const {title,baseline,paragraphs} of update.blocks) {
    const block = unique(details.filter(b=>b.title===title), slug+' / '+title)
    const valid = lines => digest([block.role??null,...lines]) === baseline
    assert(paragraphs.length && paragraphs.every(validText))
    const end = block.paragraphs.slice(-paragraphs.length)
    if (same(end,paragraphs) && valid(block.paragraphs.slice(0,-paragraphs.length))) continue
    assert(valid(block.paragraphs) && !paragraphs.some(p=>block.paragraphs.includes(p)),
      slug+' / '+title+': изменён текст. Нужна ручная сверка')
    block.paragraphs.push(...paragraphs)
  }
  if (update.entries) await appendEntries(db, service, details, update.entries)
  return {ids, details}
}

async function prepare(db) {
  const {services} = await catalogue(db,true)
  const {rows:people} = await db.query('SELECT id,surname,given,status FROM specialists')
  const changes = []
  for (const update of manifest) {
    const {slug} = update
    const s = unique(services.filter(x=>x.slug===slug),slug)
    const {ids,details} = await additions(db,s,update,people)
    const edit = !same(details,s.details)
    if (ids.length || edit) changes.push({
      slug, id:s.id, revision:s.revision, ids, existing:s.specialistIds,
      ...(edit && {before:s.details, after:details}),
    })
  }
  return changes
}

async function check(db, plan, undo) {
  const {services} = await catalogue(db,true)
  const {rows} = await db.query("SELECT entity_id,new_revision FROM admin_audit WHERE request_id=$1 AND entity='services'",
    [undo ? plan.undoId : plan.requestId])
  assert.equal(rows.length,plan.changes.length,'Не совпадает число операций в журнале')
  for (const c of plan.changes) {
    const s = unique(services.filter(x=>x.id===c.id && x.slug===c.slug),c.slug)
    const event = unique(rows.filter(r=>r.entity_id===c.id),c.slug)
    assert(s.revision===event.new_revision, c.slug+': после операции была новая правка')
    assert(same(s.specialistIds,undo ? c.existing : c.existing.concat(c.ids)),c.slug+': связи изменились')
    if (c.before) assert(same(s.details,undo ? c.before : c.after),c.slug+': блоки изменились')
  }
}

async function write(db, plan, undo) {
  await db.query('SELECT id FROM services WHERE id=ANY($1::uuid[]) ORDER BY id FOR UPDATE',
    [plan.changes.map(c=>c.id)])
  if (undo) await check(db,plan,false)
  else assert(same(await prepare(db),plan.changes),'План устарел или применён. Сверьте изменения')
  for (const c of plan.changes) {
    const id = c.id
    const oldRevision = (await db.query('SELECT revision FROM services WHERE id=$1',[id])).rows[0].revision
    const before = await auditState(db,'services',id)
    const fields = []
    if (c.before) {
      await db.query('UPDATE services SET details=$2::jsonb WHERE id=$1',[id, JSON.stringify(undo ? c.before : c.after)])
      fields.push('details')
    }
    if (c.ids.length) {
      if (undo) {
        await db.query('DELETE FROM service_specialists WHERE service_id=$1 AND specialist_id=ANY($2::uuid[])',[id,c.ids])
      } else {
        await db.query(`INSERT INTO service_specialists(service_id,specialist_id,position)
          SELECT $1,id,n+(SELECT COALESCE(max(position),-1) FROM service_specialists WHERE service_id=$1)
          FROM unnest($2::uuid[]) WITH ORDINALITY t(id,n)`,[id,c.ids])
      }
      fields.push('specialistIds')
    }
    const newRevision = (await db.query('SELECT revision FROM services WHERE id=$1',[id])).rows[0].revision
    assert.notEqual(newRevision,oldRevision)
    await recordChange(db,{actor:'system',requestId:undo ? plan.undoId : plan.requestId,
      entity:'services',entityId:id,action:'services.update',oldRevision,newRevision,before,fields})
  }
  await check(db,plan,undo)
}

const pool = createPool(config)
try {
  if (!await schemaReady(pool)) {
    const local = process.env.NODE_ENV==='development' && process.env.DEV_PAUSE_MEDIA_CLEANUP==='1' &&
      config.host==='127.0.0.1' && config.port===55532
    assert(local && await schemaReady(pool,true),'Проверьте версию схемы')
    assert.equal((await pool.query('SELECT name FROM pgmigrations ORDER BY id DESC LIMIT 1')).rows[0].name,
      '1797465627000-video-editors')
  }
  if (mode==='plan') {
    const changes = await transaction(pool,prepare,'repeatable read')
    const plan = {target,requestId:randomUUID(),undoId:randomUUID(),changes}
    await writeFile(file,JSON.stringify(plan,null,2),{flag:'wx',mode:0o600})
    for (const c of changes) console.log(c.slug,'+специалистов',c.ids.length,'+блоков с дополнениями',
      c.before ? c.before.filter((b,i)=>!same(b,c.after[i])).length : 0,
      '+новых пунктов',c.before ? c.after.length-c.before.length : 0)
    console.log('Изменяемых услуг',changes.length)
  } else {
    const plan = JSON.parse(await readFile(file,'utf8'))
    assert(plan.target===target,'Другая база или пакет')
    if (mode.startsWith('verify')) await transaction(pool,db=>check(db,plan,mode==='verify-rollback'),'repeatable read')
    else await transaction(pool,db=>write(db,plan,mode==='rollback'),'serializable')
    console.log(mode,'OK',plan.changes.length)
  }
} finally {
  await pool.end()
}
