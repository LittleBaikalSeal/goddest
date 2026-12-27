import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import sharp from 'sharp'
import { auth, media, origin } from './admin-http.mjs'
import { processVideo } from '../dist/features/media/video.js'
import { importReviews, sourceResult } from '../dist/features/reviews/sources.js'

const api = origin + '/api/admin/v1/reviews'
const files = origin + '/api/admin/v1/media'
const { pool } = media
const published = async id => (await (await fetch(origin + '/api/v1/reviews')).json()).items.find(r => r.id === id)

async function request(path, method, data, current, expected = 200) {
  const headers = { authorization: auth(1), 'content-type': 'application/json' }
  if (current) headers['if-match'] = '"' + current.revision + '"'
  const response = await fetch(api + path, { method, headers, body: JSON.stringify(data) })
  const body = response.status === 204 ? null : await response.json()
  assert.equal(response.status, expected, JSON.stringify(body))
  return body
}

async function upload(data, purpose = 'review', user = 1) {
  const response = await fetch(files + '?purpose=' + purpose, {
    method:'POST', headers:{ authorization:auth(user), 'content-type':'application/octet-stream' }, body:data,
  })
  const body = await response.json()
  assert.equal(response.status, purpose === 'review-video' ? 202 : 201, JSON.stringify(body))
  return body.assetId
}

test('manual reviews: drafts, ordered media, private access, visibility, links and revision', async t => {
  const id = randomUUID(), category = randomUUID(), service = randomUUID(), person = randomUUID()
  const path = '/' + id
  await pool.query("INSERT INTO service_categories(id,title,slug,status,published_at) VALUES($1,'Test',$1::uuid::text,'published',now())",[category])
  t.after(async () => {
    await pool.query('DELETE FROM reviews WHERE id=$1',[id])
    await pool.query('DELETE FROM specialists WHERE id=$1',[person])
    await pool.query('DELETE FROM services WHERE id=$1',[service])
    await pool.query('DELETE FROM service_categories WHERE id=$1',[category])
  })
  await pool.query("INSERT INTO services(id,title,slug,category_id,status,published_at) VALUES($1,'Test',$1::uuid::text,$2,'published',now())",[service,category])
  const jpg = await sharp({create:{width:60,height:100,channels:3,background:'blue'}}).jpeg().toBuffer()
  const portrait = await upload(jpg,'portrait')
  await pool.query(`INSERT INTO specialists(id,surname,given,portrait_id,portrait_width,face_center,status,published_at)
    VALUES($1,'Test','Doctor',$2,1,0.5,'published',now())`,[person,portrait])
  const a = await upload(jpg), b = await upload(jpg)
  const video = await upload(await readFile(new URL('../test/fixtures/review.mp4',import.meta.url)),'review-video')
  const data = { author:'Автор', date:'2026-01-02', branchId:null, rating:4.3, source:'yandex', text:'',
    photos:[],video:null,status:'pending',serviceIds:[service],specialistIds:[person] }
  assert.equal((await fetch(api)).status,401)
  for (const invalid of [{},{photos:[a,a]},{photos:[portrait]},{photos:[await upload(jpg,'review',2)]},
    {video},{text:'Hi',rating:6},{text:'Hi',date:'2026-02-30'}]) {
    await request('','POST',{ ...data,id,...invalid },null,422)
  }
  await processVideo(media,new AbortController().signal)
  const draft = await request('','POST',{...data,id,video},null,201)
  assert.equal(await published(id),undefined)
  assert.equal((await fetch(origin+draft.video.url)).status,404)
  const edited = await request(path,'PUT',{...data,photos:[b,a],video,text:'Текст'},draft)
  assert.deepEqual(edited.photos.map(p => p.id),[b,a])
  await request(path+'/status','PATCH',{status:'published'},draft,412)
  const live = await request(path+'/status','PATCH',{status:'published'},edited)
  const row = await published(id)
  assert.equal(row.revision,undefined)
  assert.equal(row.author,data.author)
  assert.equal(row.date,data.date)
  assert.equal(row.rating,4.3)
  assert.deepEqual(row.specialistIds,[person])
  assert.deepEqual(row.serviceIds,[service])
  assert.equal((await fetch(origin+row.photos[0].url)).status,200)
  const headers = { authorization:auth(2) }
  assert.equal((await fetch(files+'/'+b+'/work-preview',{headers})).status,200)
  assert.equal((await fetch(files+'/'+b+'/original',{headers})).status,404)
  const grant = await (await fetch(files+'/'+video+'/access',{method:'POST',headers})).json()
  for (const url of [grant.url,row.video.url]) {
    const range = await fetch(origin+url,{headers:{Range:'bytes=0-9'}})
    assert.equal(range.status,206)
    assert.equal((await range.arrayBuffer()).byteLength,10)
  }
  await pool.query("UPDATE service_categories SET status='hidden' WHERE id=$1",[category])
  await pool.query("UPDATE specialists SET status='hidden' WHERE id=$1",[person])
  assert.deepEqual((await published(id)).serviceIds,[])
  assert.deepEqual((await published(id)).specialistIds,[])
  const hidden = await request(path+'/status','PATCH',{status:'hidden'},live)
  assert.equal((await fetch(origin+row.video.url)).status,404)
  assert.equal((await fetch(origin+row.photos[0].url)).status,404)
  const photo = await request(path,'PUT',{...data,photos:[a],status:'published'},hidden)
  const text = await request(path,'PUT',{...data,text:'Спасибо',status:'published'},photo)
  assert.equal((await fetch(origin+photo.photos[0].url)).status,404)
  await request(path,'DELETE',undefined,text,204)
  assert.equal(await published(id),undefined)
})

test('existing importer keeps approved content, edits and deletion decisions without network calls', async t => {
  const id = randomUUID()
  await pool.query(`INSERT INTO branches(id,slug,address,phone,map_url,status,published_at)
    VALUES($1,$1::uuid::text,'Test','+7 (902) 355-55-86','https://yandex.ru/maps/','published',now())`,[id])
  t.after(async () => {
    await pool.query('DELETE FROM reviews WHERE source_id IN (SELECT id FROM review_sources WHERE branch_id=$1)',[id])
    await pool.query('DELETE FROM review_sources WHERE branch_id=$1',[id])
    await pool.query('DELETE FROM branches WHERE id=$1',[id])
  })
  const source = await request('/sources','POST',{branchId:id,url:'https://yandex.ru/maps/org/'+Date.now()+'/'},null,201)
  const raw='https://example.invalid/?access=privateMarker'
  await sourceResult(pool,source.id,{error:raw})
  assert(!JSON.stringify((await pool.query('SELECT last_error FROM review_sources WHERE id=$1',[source.id])).rows).includes('privateMarker'))
  await pool.query('UPDATE review_sources SET last_error=$2 WHERE id=$1',[source.id,raw])
  assert(!JSON.stringify(await request('/sources','GET')).includes('privateMarker'))
  const sourcePath = '/sources/'+source.id
  await request(sourcePath,'PATCH',{enabled:false})
  await request(sourcePath,'PATCH',{enabled:true})
  const row = { externalId:'1',author:'Автор',rating:4,text:'Текст',date:'12 марта' }
  const actor={actor:'telegram',telegramId:'1',requestId:randomUUID()}
  assert.equal((await importReviews(pool,source,[row],actor)).added,1)
  await importReviews(pool,source,[row],actor)
  const audit = async () => (await pool.query(
    'SELECT action,changes FROM admin_audit WHERE entity_id=$1 ORDER BY occurred_at',[source.id])).rows
  const logged = await audit()
  assert.deepEqual(logged.map(item=>item.action),['review_sources.create','review_sources.update',
    'review_sources.update','review_sources.import'])
  assert.deepEqual(logged[1].changes.history.details,[{label:'Получать отзывы',before:'Да',after:'Нет'}])
  assert(!/Автор|Текст|https:/.test(JSON.stringify(logged)))
  const find = async () => (await request('','GET')).items.find(r=>r.sourceId===source.id)
  const draft = await find()
  const path = '/'+draft.id
  assert.equal(await published(draft.id),undefined)
  await request(path,'PUT',{text:'Изменение'},draft,422)
  await request(path+'/status','PATCH',{status:'published'},draft)
  await importReviews(pool,source,[row])
  assert.equal((await published(draft.id)).text,row.text)
  await importReviews(pool,source,[{...row,text:'Исправление'}])
  assert.equal(await published(draft.id),undefined)
  await request(path,'DELETE',undefined,await find(),204)
  await importReviews(pool,source,[row])
  assert.equal(await find(),undefined)
  assert.deepEqual(await audit(),logged)
})

test('review pins: three exclusive positions, revision checks and release on unpublish', async t => {
  const ids = Array.from({ length: 4 }, () => randomUUID())
  t.after(async () => { await pool.query('DELETE FROM reviews WHERE id=ANY($1::uuid[])', [ids]) })
  const reviews = await Promise.all(ids.map(id => request('', 'POST', {
    id, author: 'Анна', text: 'Спасибо', rating: 5, date: '2026-08-22', source: 'manual',
    branchId: null, photos: [], video: null, serviceIds: [], specialistIds: [], status: 'published',
  }, null, 201)))
  const pin = (review, pinPosition, expected) =>
    request('/' + review.id + '/pin', 'PATCH', { pinPosition }, review, expected)
  const [first, second] = await Promise.all(reviews.slice(0, 3).map((review, i) => pin(review, i + 1)))
  assert.equal((await published(ids[2])).pinPosition, 3)
  await pin(reviews[0], null, 412)
  await pin(reviews[3], 4, 422)
  await pin(reviews[3], 1, 409)
  assert.equal((await pin(second, null)).pinPosition, null)
  const moved = await pin(first, 2)
  const hidden = await request('/' + first.id + '/status', 'PATCH', { status: 'hidden' }, moved)
  assert.equal(hidden.pinPosition, null)
  await pin(hidden, 2, 409)
  assert.equal((await pin(reviews[3], 2)).pinPosition, 2)
})
