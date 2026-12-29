// Article group for clinic-transfer.mjs. Only the known mismatched acne body may be replaced.
import assert from 'node:assert/strict'
import { createHash, randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { isDeepStrictEqual as same } from 'node:util'
import { auditState, recordChange } from '../dist/db/audit.js'
import { readArticle, requireImage, saveArticle } from '../dist/features/articles/store.js'

const acneId = 'c180d1f8-c90a-4d0f-9bf9-80d8fdaa6bef'
const comparisonBody = '194f5852e92224510f202b7dc774d1b66b44c6b86516f35d396cae33683a2c2d'
const hash = data => createHash('sha256').update(data).digest('hex')
const normalize = title => title.toLowerCase().replace(/ё/g,'е').replace(/[^\p{L}\d]/gu,'')

async function references(db) {
  const people = await db.query(`SELECT id FROM specialists WHERE status='published'
    AND surname='Якубовская' AND given='Марьям Маратовна'`)
  assert.equal(people.rowCount,1,'Проверьте автора статей')
  const {rows} = await db.query(`SELECT id,slug FROM services WHERE status='published'
    AND slug IN ('acne','injections','aesthetics')`)
  assert.equal(rows.length,3,'Проверьте связанные услуги')
  return {authorId:people.rows[0].id,services:Object.fromEntries(rows.map(s=>[s.slug,s.id]))}
}

async function checkTitles(db,rows) {
  const existing = (await db.query('SELECT id,title FROM articles')).rows
  const titles = new Set(existing.map(s=>normalize(s.title)))
  for (const row of rows) {
    if (row.old) continue
    const title = normalize(row.input.title)
    assert(title && !titles.has(title) && !existing.some(s=>s.id===row.id),'Совпадение названий или ID статей')
    titles.add(title)
  }
}

function editable({id,slug,revision,status,upcoming,...input}) {
  return input
}

export async function planArticles(db,dir,publish) {
  const manifest = JSON.parse(await readFile(join(dir,'manifest.json'),'utf8'))
  assert.deepEqual(manifest.map(a=>a.service),['acne','injections','aesthetics','injections'])
  const refs = await references(db)
  const rows = []
  for (const {source,service,title,description,published,image,sections} of manifest) {
    const serviceId = refs.services[service]
    if (service==='acne') {
      const current = await readArticle(db,true,acneId)
      assert(current && current.title===title && current.authorId===refs.authorId && current.status==='published' &&
        !current.vkVideo && !current.videoAssetId && hash(JSON.stringify(current.sections))===comparisonBody,
        'Статья об акне уже перенесена или изменена. Проверьте её в редакторе.')
      const {rows:[{timestamp}]} = await db.query('SELECT published_at::text AS timestamp FROM articles WHERE id=$1',[acneId])
      const old = editable(current)
      const serviceIds = [...new Set([...old.serviceIds,serviceId])].sort()
      rows.push({id:acneId,slug:current.slug,status:current.status,revision:current.revision,source,old,timestamp,
        input:{...old,sections,serviceIds}})
    } else {
      assert(/^[\w-]+\.(jpg|png|webp)$/.test(image.file))
      assert.equal(hash(await readFile(join(dir,image.file))),image.sha,image.file)
      const id = randomUUID()
      rows.push({id,slug:id,source,image,status:publish?'published':'draft',input:{
        title,description,published,pinned:false,sections,authorId:refs.authorId,serviceIds:[serviceId],
        imageId:null,coverId:null,vkVideo:null,videoAssetId:null,previewId:null,
      }})
    }
  }
  await checkTitles(db,rows)
  for (const row of rows) console.log(row.input.title,row.status,row.input.sections.length,'разделов')
  return {rows,refs,requestId:randomUUID()}
}

export async function stageArticles(plan,stage) {
  for (const row of plan.rows) {
    if (!row.old) row.input.imageId = await stage(row.image.file,row.image.sha)
  }
}

export async function verifyArticles(db,plan) {
  const {rows:events} = await db.query(`SELECT entity_id,new_revision FROM admin_audit
    WHERE request_id=$1 AND entity='articles' AND actor='system'`,[plan.requestId])
  assert.equal(events.length,plan.rows.length,'Проверьте журнал переноса статей')
  for (const row of plan.rows) {
    const article = await readArticle(db,true,row.id)
    assert(article && article.revision===events.find(e=>e.entity_id===row.id)?.new_revision &&
      article.status===row.status && article.slug===row.slug && same(editable(article),row.input),
      'Изменено содержание или ревизия статьи '+row.slug)
    const visible = await readArticle(db,false,row.slug)
    if (row.status==='published') assert(visible?.id===row.id && same(visible.sections,row.input.sections),row.slug)
    else assert(!visible,row.slug)
  }
}

export async function writeArticles(db,plan,actor,undo) {
  await db.query('SELECT id FROM articles WHERE id=ANY($1::uuid[]) ORDER BY id FOR UPDATE',[plan.rows.map(r=>r.id)])
  if (undo) await verifyArticles(db,plan)
  else {
    assert(same(await references(db),plan.refs),'Изменились автор или связанные услуги')
    await checkTitles(db,plan.rows)
  }
  for (const row of plan.rows) {
    const {id,status} = row
    const current = await readArticle(db,true,id)
    if (!undo && row.old) assert(current?.revision===row.revision && same(editable(current),row.old),'Статья изменена')
    const before = current && await auditState(db,'articles',id)
    const input = undo ? row.old : row.input
    if (!input) {
      // Deleting an article cascades to equipment links managed by a different editor.
      assert(!(await db.query('SELECT 1 FROM equipment_articles WHERE article_id=$1 LIMIT 1',[id])).rowCount,
        'Статья связана с оборудованием')
      await db.query('DELETE FROM articles WHERE id=$1',[id])
    } else {
      requireImage(input.imageId)
      await saveArticle(db,id,input,current && {status,video_id:null})
      if (row.old) {
        // The editor accepts a date only. Keep the original time and article ordering.
        await db.query(`UPDATE articles SET published_at=$2 WHERE id=$1 AND published_at IS DISTINCT FROM $2`,[id,row.timestamp])
      } else if (status==='published') await db.query("UPDATE articles SET status='published' WHERE id=$1",[id])
    }
    const result = await readArticle(db,true,id)
    if (undo) assert(row.old ? result && same(editable(result),row.old) && result.status===status && result.slug===row.slug : !result)
    await recordChange(db,{...actor,before,entity:'articles',entityId:id,
      action:!input?'articles.delete':current?'articles.update':'articles.create',
      oldRevision:current?.revision,newRevision:result?.revision,
      fields:!input?[]:current?['sections','serviceIds']:[...Object.keys(input),'status']})
  }
  if (!undo) await verifyArticles(db,plan)
}
