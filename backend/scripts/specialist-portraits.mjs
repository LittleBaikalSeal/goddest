// One-off content transfer. See docs/specialist-portraits.md. Run from backend/.
import assert from 'node:assert/strict'
import { createHash, randomUUID } from 'node:crypto'
import { mkdir, mkdtemp, readFile, rmdir, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Readable } from 'node:stream'
import { Client } from 'minio'
import { databaseConfig, storageConfig } from '../dist/config.js'
import { auditState, recordChange } from '../dist/db/audit.js'
import { createPool, transaction } from '../dist/db/pool.js'
import { schemaReady } from '../dist/db/schema.js'
import { uploadStream } from '../dist/features/media/uploads.js'
import { person, readPeople, readTags, savePerson } from '../dist/features/specialists/store.js'

const senior = ['Косметолог', 'Старшая медсестра']
const nurse = ['Косметолог', 'Медсестра']
const spa = ['Массажист', 'СПА-технолог']
const portraits = [
  [48821,'Якубовская'], [48822,'Тегерлина'], [48823,'Красноярская'], [48824,'Курова'],
  [48825,'Благовская'], [48826,'Мухаметжанова',senior], [48827,'Бизяева'],
  [48828,'Позднякова',nurse], [48829,'Бруква',nurse], [48830,'Бугор',nurse],
  [48831,'Глушенкова',senior], [48832,'Хасянова',senior], [48833,'Мударисова'],
  [48834,'Зайкина',spa], [48835,'Шейерман',spa], [24452,'Мурадова',['Косметолог-эстетист']],
]
// Stable IDs from the clinic import. A namesake must never receive the portrait.
const expected = {
  48821: 'c8df93f1-8680-4614-ba8b-ae848d681d5e',
  48822: '563685b3-996d-4db5-be9d-a831f369fe14',
  48823: '32487652-ab61-4a0d-b07e-46478c27a970',
  48824: '76473d9f-d2f8-4c5b-8cf0-353461b3f0ec',
  48825: '9cf0fdf7-a093-4e6d-94be-4f4926df0baa',
  48826: '1b320c72-f667-4c40-a045-fc2452b8fa01',
  48827: 'd1230ebc-217b-4e43-824f-b404467c4ed6',
  48828: '8dc0fe00-1f0f-482c-89b7-7d82f3204ada',
  48829: '74848756-5b30-4f9d-8881-28299a2510de',
  48830: 'b543e5dc-5da5-4ebd-a9fb-db95684cd7bd',
  48831: '6b83c32f-5c26-403a-b7b1-756a8b2d5715',
  48832: '919c4e2a-5799-4ac4-866b-8dd3765dad43',
  48833: '505bb1bb-b96e-42ce-83c3-f504338fbf7c',
  48834: '6620d969-e47d-4592-994c-0ff0c2b92e7f',
  48835: '0dee2bb3-9433-4c7e-a7af-fb05ad66cb97',
}
const aliases = { Бизяева: 'Визяева', Мударисова: 'Мудариссова' }
const [, , mode, pack, run] = process.argv
assert(['plan','apply','verify','rollback'].includes(mode) && pack && run, 'plan|apply|verify|rollback PACK RUN')
const config = databaseConfig(process.env)
assert(!config.connectionString,'Для привязки плана используйте PGHOST, PGPORT и PGDATABASE')
const pool = createPool(config)
const { bucket, ...options } = storageConfig(process.env)
const storage = new Client(options)
const tmpDir = await mkdtemp(join(tmpdir(),'portraits-'))
const hash = data => createHash('sha256').update(data).digest('hex')
const target = hash(JSON.stringify([config.host,config.port,config.database,options.endPoint,options.port,options.useSSL,bucket]))
const file = join(run,'plan.json')
const backup = id => join(run,id+'.original')

async function mediaInfo(id) {
  return (await pool.query(`SELECT a.object_key,a.original_name,a.sha256,v.object_key AS variant,v.sha256 AS digest
    FROM media_assets a JOIN media_variants v ON v.asset_id=a.id
    WHERE a.id=$1 AND a.state='ready' AND v.profile='portrait' AND v.recipe=1 AND v.mime='image/webp'`,[id])).rows[0]
}

async function download(key, digest) {
  const bytes = await (await storage.getObject(bucket,key)).toArray()
  const data = Buffer.concat(bytes)
  assert.equal(hash(data),digest.toString('hex'),key)
  return data
}

async function checkMedia(id, sha) {
  const info = await mediaInfo(id)
  assert(info && info.sha256.toString('hex') === sha, 'Нет готового портрета ' + id)
  await download(info.object_key,info.sha256)
  await download(info.variant,info.digest)
}

// Keep only a fingerprint of the fields that must not change.
function snapshot({id,revision,position,surname,portraitId,tags,specializationIds,...rest}) {
  return {id,revision,position,surname,portraitId,tags,specializationIds,other:hash(JSON.stringify(rest))}
}

async function plan() {
  const people = await readPeople(pool,true)
  const tags = await readTags(pool,true)
  const extra = []
  function tagId(title) {
    const found = [...tags,...extra].filter(t=>t.title===title)
    assert(found.length<=1,'Дублируется должность '+title)
    if (found.length) return found[0].id
    const id = randomUUID()
    extra.push({id,title})
    return id
  }
  const order = people.map(p=>p.id)
  const slots = people.map(p=>p.position)
  assert.equal(new Set(slots).size,slots.length,'Совпадают позиции в списке')
  const rows = []
  for (const [node,name,roles] of portraits) {
    const matches = people.filter(p=>p.surname===name || p.surname===aliases[name])
    assert(matches.length===1 || (name==='Мурадова' && !matches.length),'Проверьте совпадение для '+name)
    const p = matches[0]
    if (expected[node]) assert.equal(p.id,expected[node],name)
    if (name==='Мурадова' && p) assert.equal(p.given.split(' ')[0],'Сабина')
    const id = p?.id ?? randomUUID()
    if (!p) {
      order.push(id)
      slots.push(slots.at(-1)+1)
    }
    const surname = name==='Бизяева' ? name : p?.surname ?? name
    const titles = name==='Благовская' ? [...new Set([...p.tags,'Терапевт'])] : roles ?? p.tags
    const row = {node,id,surname,titles,ids:titles.map(tagId),old:p ? snapshot(p) : null,
      sha:hash(await readFile(join(pack,node+'.png')))}
    if (p?.portraitId) {
      const info = await mediaInfo(p.portraitId)
      assert(info,'Недоступен исходный портрет '+surname)
      const data = await download(info.object_key,info.sha256)
      await writeFile(backup(id),data,{mode:0o600,flag:'wx'})
      row.original = {sha:hash(data),name:info.original_name}
    }
    rows.push(row)
  }
  const find = name => rows.find(r=>r.surname===name).id
  const move = find('Бизяева')
  order.splice(order.indexOf(move),1)
  order.splice(order.indexOf(find('Благовская'))+1,0,move)
  for (const p of people) {
    assert(rows.some(r=>r.id===p.id) || slots[order.indexOf(p.id)]===p.position,'Перенос затронет постороннюю карточку')
  }
  for (const row of rows) {
    row.position = slots[order.indexOf(row.id)]
    console.log(row.node,row.surname,row.old?.position ?? 'создать','→',row.position,row.titles.join(' / '))
  }
  const data = {target,requestId:randomUUID(),rows,extra,order,slots}
  await writeFile(file,JSON.stringify(data,null,2),{flag:'wx',mode:0o600})
}

async function stage(row, undo, actor) {
  const id = row.old?.portraitId
  if (undo && !id) return null
  const sha = undo ? row.original.sha : row.sha
  const data = await readFile(undo ? backup(row.id) : join(pack,row.node+'.png'))
  assert.equal(hash(data),sha)
  // Reuse a ready original after an interrupted run. Never delete or overwrite a key.
  const existing = (await pool.query(`SELECT a.id FROM media_assets a JOIN media_variants v ON v.asset_id=a.id
    WHERE a.state='ready' AND a.sha256=$1 AND (a.id=$2 OR a.uploader_id IS NULL)
    AND v.profile='portrait' AND v.recipe=1 ORDER BY (a.id=$2) DESC,a.created_at LIMIT 1`,
    [Buffer.from(sha,'hex'),id])).rows[0]
  const asset = existing?.id ?? (await uploadStream({pool,storage,bucket,tmpDir},Readable.from([data]),actor,
    {purpose:'portrait',fileName:undo ? row.original.name : row.node+'.png'})).assetId
  await checkMedia(asset,sha)
  return asset
}

async function checkState(db, data, applied) {
  const people = await readPeople(db,true)
  const tags = await readTags(db,true)
  const {rows:events} = await db.query(`SELECT entity_id,new_revision FROM admin_audit
    WHERE request_id=$1 AND entity IN ('specialist','specialization')`,[data.requestId])
  const revision = id => events.find(e=>e.entity_id===id)?.new_revision
  assert.equal(events.length,applied ? data.rows.length+data.extra.length : 0,'Проверьте состояние переноса')
  for (const t of data.extra) {
    const tag = tags.find(x=>x.title===t.title)
    if (applied) assert(tag?.id===t.id && tag.revision===revision(t.id),t.title)
    else assert(!tag,t.title)
  }
  for (const row of data.rows) {
    const p = people.find(x=>x.id===row.id)
    if (applied) {
      assert(p && p.revision===revision(row.id) && p.position===row.position && p.surname===row.surname,row.surname)
      assert.deepEqual(p.tags,row.titles)
      assert.deepEqual(p.specializationIds,row.ids)
      if (row.old) assert.equal(snapshot(p).other,row.old.other)
      else assert(p.status==='published' && p.given==='Сабина')
    } else {
      assert.deepEqual(p ? snapshot(p) : null,row.old)
      row.ids.forEach((id,i)=>assert([...tags,...data.extra].some(t=>t.id===id && t.title===row.titles[i])))
    }
  }
  const previous = data.rows.filter(r=>r.old).map(r=>r.old)
  const order = applied ? data.order : data.slots.slice(0,people.length).map((slot,i)=>
    previous.find(p=>p.position===slot)?.id ?? data.order[i])
  assert.deepEqual(people.map(p=>p.id),order)
  assert.deepEqual(people.map(p=>p.position),data.slots.slice(0,people.length))
  return people
}

async function change(db, row, current, undo, actor) {
  const {id,asset} = row
  const before = current && await auditState(db,'specialist',id)
  const event = {...actor,entity:'specialist',entityId:id,oldRevision:current?.revision,before}
  if (undo && !row.old) {
    // Only the card created by this request. External references prevent deletion via FK.
    await db.query('DELETE FROM specialists WHERE id=$1',[id])
    return recordChange(db,{...event,action:'specialist.delete',fields:[]})
  }
  const {surname,position} = undo ? row.old : row
  const ids = undo ? row.old.specializationIds : row.ids
  const fields = ['portraitId']
  if (current) {
    await db.query('UPDATE specialists SET portrait_id=$2,surname=$3,position=$4 WHERE id=$1',[id,asset,surname,position])
    if (current.surname!==surname) fields.push('surname')
    if (current.position!==position) fields.push('position')
    if (current.specializationIds.join()!==ids.join()) {
      fields.push('specializationIds')
      await db.query('DELETE FROM specialist_specializations WHERE specialist_id=$1',[id])
      await db.query(`INSERT INTO specialist_specializations(specialist_id,specialization_id,position)
        SELECT $1,item,ord-1 FROM unnest($2::uuid[]) WITH ORDINALITY t(item,ord)`,[id,ids])
    }
  } else {
    assert(surname==='Мурадова' && row.node===24452)
    await savePerson(db,id,person.parse({surname,given:'Сабина',description:'',position,portraitId:asset,
      portraitWidth:2,faceCenter:50,homePortrait:null,videoAssetId:null,specializationIds:ids,branchIds:[]}))
    await db.query("UPDATE specialists SET status='published',published_at=now() WHERE id=$1",[id])
    fields.push('surname','given','position','specializationIds','status')
  }
  const {rows:[result]} = await db.query('SELECT revision FROM specialists WHERE id=$1',[id])
  await recordChange(db,{...event,action:current?'specialist.update':'specialist.create',newRevision:result.revision,fields})
}

async function transfer(data) {
  assert.equal(data.target,target,'Изменилось окружение PostgreSQL или MinIO')
  const undo = mode==='rollback'
  const actor = {actor:'system',requestId:undo ? randomUUID() : data.requestId}
  const people = await checkState(pool,data,mode!=='apply')
  if (mode==='verify') {
    for (const row of data.rows) await checkMedia(people.find(p=>p.id===row.id).portraitId,row.sha)
    return
  }
  for (const row of data.rows) row.asset = await stage(row,undo,actor)
  await transaction(pool,async db=>{
    await db.query('SELECT id FROM specialists ORDER BY id FOR UPDATE')
    await db.query('SELECT id FROM specializations ORDER BY id FOR UPDATE')
    const current = await checkState(db,data,undo)
    const assets = [...new Set(data.rows.map(r=>r.asset).filter(Boolean))]
    const locked = await db.query("SELECT id FROM media_assets WHERE id=ANY($1::uuid[]) AND state='ready' ORDER BY id FOR UPDATE",[assets])
    assert.equal(locked.rowCount,assets.length)
    if (!undo) for (const t of data.extra) {
      const {rows:[tag]} = await db.query('INSERT INTO specializations(id,title,position) VALUES($1,$2,0) RETURNING revision',[t.id,t.title])
      await recordChange(db,{...actor,entity:'specialization',entityId:t.id,action:'specialization.create',newRevision:tag.revision,fields:['title','position']})
    }
    for (const row of data.rows) await change(db,row,current.find(p=>p.id===row.id),undo,actor)
    if (undo) for (const t of data.extra) {
      const before = await auditState(db,'specialization',t.id)
      const {rows:[tag]} = await db.query('DELETE FROM specializations WHERE id=$1 RETURNING revision',[t.id])
      await recordChange(db,{...actor,entity:'specialization',entityId:t.id,action:'specialization.delete',oldRevision:tag.revision,fields:[],before})
    }
    if (!undo) await checkState(db,data,true)
    else {
      const restored = await readPeople(db,true)
      for (const row of data.rows) {
        const p = restored.find(x=>x.id===row.id)
        if (!row.old) assert(!p)
        else assert.deepEqual(snapshot(p),{...row.old,revision:p.revision,portraitId:row.asset})
      }
    }
  },'serializable')
}

try {
  const local = config.host==='127.0.0.1' && Number(config.port)===55532 && options.endPoint==='127.0.0.1' && options.port===59001
  if (!await schemaReady(pool)) {
    assert(local && await schemaReady(pool,true))
    const {rows:[last]} = await pool.query('SELECT name FROM pgmigrations ORDER BY id DESC LIMIT 1')
    assert.equal(last.name,'1797465627000-video-editors')
  }
  if (mode==='plan') {
    await mkdir(run,{mode:0o700})
    await plan()
  } else await transfer(JSON.parse(await readFile(file)))
  console.log(mode,'OK')
} finally {
  await pool.end()
  await rmdir(tmpDir)
}
