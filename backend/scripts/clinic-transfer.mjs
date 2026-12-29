// One group per run. See docs/clinic-transfer.md. Never use a plan from another database.
import assert from 'node:assert/strict'
import { createHash, randomUUID } from 'node:crypto'
import { mkdir, mkdtemp, readFile, rmdir, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { basename, join, resolve, sep } from 'node:path'
import { Readable } from 'node:stream'
import { isDeepStrictEqual as same } from 'node:util'
import { Client } from 'minio'
import { databaseConfig, storageConfig } from '../dist/config.js'
import { auditState, recordChange } from '../dist/db/audit.js'
import { createPool, transaction } from '../dist/db/pool.js'
import { schemaReady } from '../dist/db/schema.js'
import { uploadStream } from '../dist/features/media/uploads.js'
import { readBranches } from '../dist/features/contacts/branches.js'
import { updateBranch, gallery } from '../dist/features/contacts/branch-input.js'
import { fields, readWorks, saveWork } from '../dist/features/works/store.js'
import { defaultTransform } from '../../shared/work-frame.mjs'

const [, , mode, group, pack, run, option] = process.argv
const purpose = { branches:'interior', works:'work', articles:'article' }
assert(['plan','apply','verify','rollback'].includes(mode) && Object.hasOwn(purpose,group) && pack && run,
  'plan|apply|verify|rollback branches|works|articles PACK RUN [--publish]')
assert(!option || (mode==='plan' && group==='articles' && option==='--publish'))
process.umask(0o077)
const config = databaseConfig(process.env)
assert(!config.connectionString)
const { bucket, ...options } = storageConfig(process.env)
const storage = new Client(options)
const pool = createPool(config)
const dir = resolve(pack,group)
const tmpDir = await mkdtemp(join(tmpdir(),'clinic-'))
const hash = data => createHash('sha256').update(data).digest('hex')
const target = hash(JSON.stringify([group,config.host,config.port,config.database,options.endPoint,options.port,bucket]))
const json = async file => JSON.parse(await readFile(file,'utf8'))
const store = (file,data) => writeFile(file,JSON.stringify(data,null,2),{flag:'wx',mode:0o600})
const prepared = join(run,'prepared.json')
const draft = join(run,'plan.json')
const verifyObject = async (key,sha) => {
  const digest = createHash('sha256')
  for await (const chunk of await storage.getObject(bucket,key)) digest.update(chunk)
  assert.equal(digest.digest('hex'),sha,'Ошибка сверки медиа')
}

async function verifyFile({id,sha}) {
  const {rows} = await pool.query(`SELECT a.object_key,a.sha256,v.object_key AS variant,v.sha256 AS digest,v.profile
    FROM media_assets a JOIN media_variants v ON a.id=v.asset_id AND v.recipe=1 AND v.mime='image/webp'
    WHERE a.id=$1 AND a.state='ready' AND a.kind='image'`,[id])
  assert(rows.length && rows[0].sha256.toString('hex')===sha,'Недоступен оригинал')
  await verifyObject(rows[0].object_key,sha)
  for (const profile of group==='works'?['work-preview','thumb']:['image']) {
    const row=rows.find(v=>v.profile===profile)
    assert(row,'Отсутствует '+profile)
    await verifyObject(row.variant,row.digest.toString('hex'))
  }
}

// Reuse completed uploads after interruption. Never write directly to an existing object.
async function stageFile(plan,file,sha) {
  const prior=plan.media.find(m=>m.sha===sha)
  if (prior) return prior.id
  const path=resolve(dir,file)
  assert(path.startsWith(dir+sep))
  const bytes=await readFile(path)
  assert.equal(hash(bytes),sha,file)
  const {rows}=await pool.query(`SELECT id FROM media_assets WHERE uploader_id IS NULL AND state='ready'
    AND sha256=$1 AND requested_profiles @> $2::text[] ORDER BY created_at,id LIMIT 1`,
    [Buffer.from(sha,'hex'),group==='works'?['work-preview','thumb']:['image']])
  const id=rows[0]?.id ?? (await uploadStream({pool,storage,bucket,tmpDir},Readable.from([bytes]),
    {actor:'system',requestId:plan.requestId},{purpose:purpose[group],fileName:basename(file)})).assetId
  await verifyFile({id,sha})
  plan.media.push({id,sha})
  return id
}

async function confirmedRevision(db,plan,entity,id) {
  const {rows}=await db.query(`SELECT a.new_revision FROM admin_audit a
    WHERE a.actor='system' AND a.request_id=$1 AND a.entity=$2 AND a.entity_id=$3
    AND NOT EXISTS (SELECT FROM admin_audit b WHERE b.request_id=$1 AND b.entity=$2
      AND b.entity_id=$3 AND b.old_revision=a.new_revision)`,[plan.requestId,entity,id])
  assert.equal(rows.length,1,'Проверьте журнал импорта')
  return rows[0].new_revision
}

async function planBranches(db) {
  const data=await json(join(dir,'manifest.json'))
  const branches=await readBranches(db,true)
  assert.deepEqual(data.map(x=>x.slug),['novosondetskiy','yugo-zapadnaya'])
  const rows=data.map(({slug,hours,directions,entrance,photos})=>{
    const b=branches.find(item=>item.slug===slug)
    assert(b?.status==='published' && b.hours===null && !b.directions.length && b.entrance===null &&
      !b.interiorPhotos.length && photos.length===4,'Проверьте текущее наполнение '+slug)
    const input=Object.fromEntries(Object.keys(updateBranch.shape).map(k=>[k,b[k]]))
    updateBranch.parse({...input,hours,directions,entrance})
    console.log(slug,photos.length,'фото, маршрутов',directions.length)
    return {slug,id:b.id,revision:b.revision,hours,directions,entrance,photos}
  })
  // The reader omits unavailable images. Even those slots belong to the editor.
  const media=await db.query('SELECT 1 FROM branch_media WHERE branch_id=ANY($1::uuid[]) LIMIT 1',[rows.map(r=>r.id)])
  assert(!media.rowCount,'В галерее уже есть фотографии')
  return {rows,requestId:randomUUID()}
}

async function checkBranches(db,plan) {
  for (const row of plan.rows) {
    const [branch]=await readBranches(db,true,{key:row.id})
    assert(branch?.status==='published' && branch.revision===await confirmedRevision(db,plan,'branch',row.id))
    for (const k of ['slug','hours','directions','entrance']) assert(same(branch[k],row[k]),row.slug+' '+k)
    assert.deepEqual(branch.interiorPhotos.map(x=>x.id),row.assets)
  }
}

async function writeBranches(db,plan,actor,undo) {
  await db.query('SELECT id FROM branches WHERE id=ANY($1::uuid[]) ORDER BY id FOR UPDATE',[plan.rows.map(r=>r.id)])
  if (undo) await checkBranches(db,plan)
  for (const row of plan.rows) {
    const {id,assets}=row
    const [b]=await readBranches(db,true,{key:id})
    const before=await auditState(db,'branch',id)
    if (!undo) {
      assert(b.revision===row.revision && b.slug===row.slug,'Филиал изменён '+row.slug)
      gallery.parse({assetIds:assets})
      const media=await db.query(`SELECT id FROM media_assets WHERE id=ANY($1::uuid[]) AND state='ready'
        AND uploader_id IS NULL AND 'image'=ANY(requested_profiles) FOR UPDATE`,[assets])
      assert.equal(media.rowCount,4)
      await db.query(`INSERT INTO branch_media(branch_id,asset_id,position)
        SELECT $1,id,n-1 FROM unnest($2::uuid[]) WITH ORDINALITY t(id,n)`,[id,assets])
    } else {
      await db.query('DELETE FROM branch_media WHERE branch_id=$1 AND asset_id=ANY($2::uuid[])',[id,assets])
    }
    const {rows:[result]}=await db.query(`UPDATE branches SET hours=$2,directions=$3,entrance=$4 WHERE id=$1 RETURNING revision`,
      [id,undo?null:row.hours,JSON.stringify(undo?[]:row.directions),undo?null:row.entrance])
    await recordChange(db,{...actor,before,action:'branch.update',entity:'branch',entityId:id,
      oldRevision:b.revision,newRevision:result.revision,fields:['hours','directions','entrance','assetIds']})
  }
  if (!undo) await checkBranches(db,plan)
}

async function workInventory(db) {
  return (await db.query(`SELECT w.id,w.revision,w.position,
    array_agg(encode(a.sha256,'hex') ORDER BY a.sha256) AS pair
    FROM works w LEFT JOIN work_photos p ON p.work_id=w.id LEFT JOIN media_assets a ON a.id=p.asset_id
    GROUP BY w.id ORDER BY w.id`)).rows
}

async function workReferences(db,data) {
  const services=(await db.query("SELECT id,slug FROM services WHERE status='published'")).rows
  const categories=(await db.query("SELECT id,title FROM work_categories")).rows
  const people=new Set((await db.query("SELECT id FROM specialists WHERE status='published'")).rows.map(p=>p.id))
  return data.map(({key,serviceSlugs,categoryTitle,specialistIds})=>{
    const serviceIds=serviceSlugs.map(slug=>{
      const service=services.find(s=>s.slug===slug)
      assert(service,slug)
      return service.id
    })
    const matches=categories.filter(c=>c.title===categoryTitle)
    assert(!categoryTitle || matches.length===1,key)
    assert(specialistIds.every(id=>people.has(id)),key)
    return {key,serviceIds,categoryId:matches[0]?.id??null,specialistIds}
  })
}

async function planWorks(db) {
  const data=await json(join(dir,'manifest.json'))
  assert.equal(data.length,115)
  const refs=await workReferences(db,data)
  const baseline=await workInventory(db)
  const pairs=new Set(baseline.map(r=>r.pair.join()))
  let position=Math.max(-1,...baseline.map(r=>r.position))
  const rows=[]
  for (const [index,work] of data.entries()) {
    const {before,after,title,description,key}=work
    const {serviceIds,categoryId,specialistIds}=refs[index]
    assert(before.sha!==after.sha,key)
    const pair=[before.sha,after.sha].sort().join()
    assert(!pairs.has(pair),'Повтор пары '+key)
    pairs.add(pair)
    const input=fields.parse({title,description,serviceIds,categoryId,position:++position,status:'draft'})
    rows.push({id:randomUUID(),input,specialistIds,key,before,after})
  }
  assert(rows.length && new Set(rows.map(r=>r.key)).size===rows.length)
  console.log(rows.length,'пар, с услугами',rows.filter(r=>r.input.serviceIds.length).length,
    'со специалистами',rows.filter(r=>r.specialistIds.length).length)
  return {requestId:randomUUID(),baseline,rows}
}

async function checkWorks(db,plan) {
  const works=await readWorks(db,true)
  const {rows}=await db.query('SELECT work_id,specialist_id FROM work_specialists WHERE work_id=ANY($1::uuid[]) ORDER BY position',[plan.rows.map(r=>r.id)])
  for (const {id,key,input,specialistIds} of plan.rows) {
    const work=works.find(w=>w.id===id)
    assert(work && work.revision===await confirmedRevision(db,plan,'works',id),key)
    for (const k of ['title','description','categoryId','serviceIds','position','status']) assert(same(work[k],input[k]),key+' '+k)
    for (const side of ['before','after']) {
      assert(work[side]?.asset.id===input[side].assetId && same(work[side].transform,defaultTransform),key)
    }
    assert.deepEqual(rows.filter(x=>x.work_id===id).map(x=>x.specialist_id),specialistIds)
  }
  assert(!(await readWorks(db,false)).some(w=>plan.rows.some(r=>r.id===w.id)))
}

async function writeWorks(db,plan,actor,undo) {
  if (undo) {
    await db.query('SELECT id FROM works WHERE id=ANY($1::uuid[]) ORDER BY id FOR UPDATE',[plan.rows.map(r=>r.id)])
    await checkWorks(db,plan)
  } else {
    assert(same(await workInventory(db),plan.baseline),'Обновите план работ')
    const refs=await workReferences(db,await json(join(dir,'manifest.json')))
    const expected=plan.rows.map(({key,input,specialistIds})=>({
      key,serviceIds:input.serviceIds,categoryId:input.categoryId,specialistIds,
    }))
    assert(same(refs,expected),'Изменились связи работ')
  }
  for (const {id,input,specialistIds} of plan.rows) {
    if (undo) {
      const before=await auditState(db,'works',id)
      const {rows:[work]}=await db.query("DELETE FROM works WHERE id=$1 AND status='draft' RETURNING revision",[id])
      await recordChange(db,{...actor,before,entity:'works',entityId:id,action:'works.delete',oldRevision:work.revision,fields:[]})
      continue
    }
    const work=await saveWork(db,id,fields.parse(input),actor)
    if (!specialistIds.length) continue
    // saveWork covers the editor fields. Links to specialists have their own revision trigger.
    const before=await auditState(db,'works',id)
    await db.query(`INSERT INTO work_specialists(work_id,specialist_id,position)
      SELECT $1,id,n-1 FROM unnest($2::uuid[]) WITH ORDINALITY t(id,n)`,[id,specialistIds])
    const {rows:[current]}=await db.query('SELECT revision FROM works WHERE id=$1',[id])
    await recordChange(db,{...actor,before,entity:'works',entityId:id,action:'works.update',
      oldRevision:work.revision,newRevision:current.revision,fields:['specialistIds']})
  }
  if (!undo) await checkWorks(db,plan)
}

async function selectGroup() {
  if (group==='articles') {
    const m=await import('./clinic-articles.mjs')
    return {plan:m.planArticles,stage:m.stageArticles,write:m.writeArticles,verify:m.verifyArticles}
  }
  if (group==='branches') return {plan:planBranches,write:writeBranches,verify:checkBranches,
    async stage(plan,stage) {
      for (const row of plan.rows) {
        row.assets=[]
        for (const photo of row.photos) row.assets.push(await stage(photo.file,photo.sha))
      }
    }}
  return {plan:planWorks,write:writeWorks,verify:checkWorks,
    async stage(plan,stage) {
      for (const row of plan.rows) for (const side of ['before','after']) {
        const {file,sha}=row[side]
        row.input[side]={assetId:await stage(file,sha),transform:defaultTransform}
      }
    }}
}

async function main() {
  const local=process.env.NODE_ENV==='development' && process.env.DEV_PAUSE_MEDIA_CLEANUP==='1' &&
    config.host==='127.0.0.1' && config.port===55532 && options.endPoint==='127.0.0.1' && options.port===59001
  if (!await schemaReady(pool)) {
    assert(local && await schemaReady(pool,true),'Проверьте миграции')
    assert.equal((await pool.query('SELECT name FROM pgmigrations ORDER BY id DESC LIMIT 1')).rows[0].name,'1797465627000-video-editors')
  }
  const task=await selectGroup()
  if (mode==='plan') {
    const plan=await transaction(pool,db=>task.plan(db,dir,option==='--publish'),'repeatable read')
    await mkdir(run,{mode:0o700})
    await store(draft,{...plan,target,media:[]})
    return
  }
  const plan=await json(prepared).catch(err=>{
    if (err.code==='ENOENT' && mode==='apply') return null
    throw err
  })
  const data=plan??await json(draft)
  assert.equal(data.target,target,'Окружение или группа не совпадают')
  if (mode==='apply') {
    const events=await pool.query("SELECT 1 FROM admin_audit WHERE request_id=$1 AND entity<>'media' LIMIT 1",[data.requestId])
    assert(!events.rowCount,'План уже применён')
    if (!plan) {
      await task.stage(data,(file,sha)=>stageFile(data,file,sha))
      await store(prepared,data)
    }
  }
  if (plan && mode!=='rollback') for (const entry of data.media) await verifyFile(entry)
  if (mode==='verify') await transaction(pool,db=>task.verify(db,data),'repeatable read')
  else {
    const actor={actor:'system',requestId:mode==='rollback'?randomUUID():data.requestId}
    await transaction(pool,db=>task.write(db,data,actor,mode==='rollback'),'serializable')
  }
  console.log('Медиа:',data.media.length)
}

try {
  await main()
  console.log(group,mode,'OK')
} finally {
  await pool.end()
  await rmdir(tmpDir)
}
