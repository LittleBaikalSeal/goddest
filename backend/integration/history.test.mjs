import test from 'node:test'
import assert from 'node:assert/strict'
import { randomInt,randomUUID } from 'node:crypto'
import sharp from 'sharp'
import { media, auth, origin } from './admin-http.mjs'
import { accessStore } from '../dist/features/admin/access.js'
import { auditState } from '../dist/db/history-fields.js'
import { describeChange } from '../dist/db/history.js'
import { readHistory } from '../dist/features/admin/history.js'

const {pool}=media
const suffix=String(randomInt(100000,999999))
const owner=auth(1,'Мария')
async function api(path,method='GET',body,row,status=200,authorization=owner) {
  const headers={'content-type':'application/json',authorization}
  if (row) headers['if-match']='"'+row.revision+'"'
  const response=await fetch(origin+'/api/admin/v1/'+path,{method,headers,body:JSON.stringify(body)})
  assert.equal(response.status,status,path)
  if (status===204) return
  return response.headers.get('content-type').includes('json')?response.json():response.text()
}
const history=params=>api('history?'+new URLSearchParams(params))

test('only owners can read the feed and the private chapter, with no mutation route',async()=>{
  const store=accessStore(pool,new Set([1,2]))
  const id=randomInt(100000,99999999)
  const invite=await store.invite(1)
  await store.claim(invite.token,{id,first_name:'София'})
  await store.decide(2,invite.id,true)
  const member=auth(id,'София '+suffix)
  assert.equal((await (await fetch(origin+'/api/admin/session',{headers:{authorization:member}})).json()).role,'admin')
  for (const path of ['history','history/help']) {
    await api(path,'GET',undefined,null,403,member)
    await api(path,'GET',undefined,null,401,'')
    for (const method of ['POST','PUT','PATCH','DELETE']) await api(path,method,{},null,404)
  }
  assert.match(await api('history/help'),/Как найти действие сотрудника/)
  await api('service-categories','POST',{title:'Сотрудник '+suffix,parentId:null,position:1},null,201,member)
  const page=await history({q:'Сотрудник '+suffix})
  const filter=page.filters.employee.find(e=>e.label==='София '+suffix)
  assert.ok(filter)
  assert.equal((await history({employee:filter.value,section:'service_categories'})).items[0].employee,'София '+suffix)
  const renamed=auth(id,'Вера '+suffix)
  await api('service-categories','POST',{title:'Смена имени '+suffix,parentId:null,position:1},null,201,renamed)
  await store.revoke(1,invite.id)
  await api('history','GET',undefined,null,403,renamed)
  await api('history/help','GET',undefined,null,403,member)
  const sameEmployee=await history({employee:filter.value,section:'service_categories'})
  assert.deepEqual(sameEmployee.items.map(item=>item.employee),['Вера '+suffix,'София '+suffix])
  const access=await history({section:'adminAccess'})
  assert(access.items.some(x=>x.title==='София' && x.description==='Доступ администратора отозван'))
  assert(!JSON.stringify(access).includes(invite.token))
})

test('old and new prices, publication, deletion, stale updates and privacy',async()=>{
  const title='Массаж лица '+suffix
  const category=await api('price-categories','POST',{title:'Уход '+suffix,parentId:null,position:1},null,201)
  const fields={title,description:'privateMarker',medicalCode:'',durationMin:40,imageId:null,
    priceKind:'fixed',options:[{amount:150000,oldAmount:170000,amountMax:null,label:''}],
    placements:[{categoryId:category.id,position:1}],isNew:false,position:2}
  const original=await api('price-items','POST',fields,null,201)
  const path='price-items/'+original.id
  const data={...fields,title:'Массаж шеи '+suffix,description:'https://example.invalid/?token=privateMarker',
    durationMin:50,options:[{...fields.options[0],amount:165000,oldAmount:180000}]}
  const current=await api(path,'PUT',data,original)
  await api(path,'PUT',fields,original,412)
  await api(path,'PUT',{...fields,options:[]},current,422)
  const page=await history({q:title,section:'price_items',action:'update'})
  assert.equal(page.items.length,1)
  const change=page.items[0]
  assert.equal(change.employee,'Мария')
  assert.equal(change.title,data.title)
  assert.equal(change.description,'Изменена стоимость процедуры')
  assert.deepEqual(change.details.map(d=>d.label).sort(),['Название','Длительность','Описание','Стоимость','Старая цена'].sort())
  assert.deepEqual(change.details.find(d=>d.label==='Длительность'),{label:'Длительность',before:'40 мин',after:'50 мин'})
  const price=change.details.find(d=>d.label==='Стоимость')
  assert.equal(price.before.replace(/\s/g,''),'1500₽')
  assert.equal(price.after.replace(/\s/g,''),'1650₽')
  assert.equal(change.details.find(d=>d.label==='Старая цена').after.replace(/\s/g,''),'1800₽')
  const published=await api(path+'/status','PATCH',{status:'published'},current)
  assert.equal((await history({q:data.title,action:'status'})).items[0].description,'Опубликована процедура')
  await api(path,'DELETE',undefined,published,204)
  const deletion=(await history({q:data.title,action:'delete'})).items[0]
  assert.equal(deletion.title,data.title)
  assert.equal(deletion.description,'Удалена процедура')
  const review={author:'privateMarker',date:'2026-02-01',text:'privateMarker',rating:5,source:'manual',branchId:null,
    photos:[],video:null,status:'pending',serviceIds:[],specialistIds:[]}
  const row=await api('reviews','POST',review,null,201)
  await api('reviews/'+row.id,'PUT',{...review,text:'privateMarker2'},row)
  const {rows}=await pool.query('SELECT changes FROM admin_audit WHERE entity_id=ANY($1)',[[row.id,original.id]])
  assert(!/privateMarker|example.invalid/.test(JSON.stringify(rows)))
  assert(!/privateMarker|example.invalid|telegram_id|entity_id|request_id|price_items\.update/.test(JSON.stringify(page)))
})

test('equal timestamps, Moscow date boundaries, legacy rows, keyset and literal search',async()=>{
  const q='Группа %_'+suffix
  await pool.query(`INSERT INTO admin_audit(actor,telegram_id,request_id,entity,entity_id,action,occurred_at,changes)
    SELECT 'telegram',2,gen_random_uuid(),'articles',gen_random_uuid(),'articles.update','2020-03-01 21:00:00.123456+00',
    jsonb_build_object('history',jsonb_build_object('title',$1::text||n,'details','[]'::jsonb)) FROM generate_series(1,61) n`,[q])
  const filter={from:'2020-03-02',to:'2020-03-02',section:'articles',q:q.toLowerCase()}
  const first=await history(filter)
  const second=await history({...filter,cursor:first.next})
  const last=await history({...filter,cursor:second.next})
  assert.deepEqual([first.items.length,second.items.length,last.items.length,last.next],[30,30,1,null])
  const items=[...first.items,...second.items,...last.items]
  assert.equal(new Set(items.map(item=>item.key)).size,61)
  assert(items.every(e=>e.day==='02.03.2020' && e.time==='00:00'))
  assert.equal((await history({q,to:'2020-03-01'})).items.length,0)
  assert.equal((await history({q:'%'+suffix})).items.length,0)
  await api('history?cursor=invalid','GET',undefined,null,422)
  for (const date of ['0000-01-01T00:00:00.000000Z','2020-03-01T21:00:00.1234567Z']) {
    const cursor=Buffer.from(date+'|'+randomUUID()).toString('base64url')
    await api('history?cursor='+cursor,'GET',undefined,null,422)
  }
  const error=await api('history?privateMarker=1','GET',undefined,null,422)
  assert(!JSON.stringify(error).includes('privateMarker'))
  await api('history?from=2020-01-02&to=2020-01-01','GET',undefined,null,422)
  await pool.query(`INSERT INTO admin_audit(actor,telegram_id,request_id,entity,entity_id,action,occurred_at,changes)
    VALUES('telegram',1,$1,'articles',$2,'articles.update','2019-10-10 10:00+00','{"fields":["title"],"extra":"privateMarker"}')`,[randomUUID(),randomUUID()])
  const legacy=await history({from:'2019-10-10',to:'2019-10-10'})
  assert.equal(legacy.items[0].title,null)
  assert.deepEqual(legacy.items[0].details,[])
  assert(!JSON.stringify(legacy).includes('privateMarker'))
})

test('large feed on disposable transaction',async t=>{
  const client=await pool.connect()
  try {
    await client.query('BEGIN')
    await client.query(`INSERT INTO admin_audit(actor,telegram_id,request_id,entity,entity_id,action,occurred_at,changes)
      SELECT 'telegram',1000+n%20,gen_random_uuid(),'services',gen_random_uuid(),'services.update',
        now()-n*interval '1 second',jsonb_build_object('history',jsonb_build_object('title','Программа '||n,'details','[]'::jsonb))
        FROM generate_series(1,100000) n`)
    for (const filter of [{},{q:'Программа 98765'}]) {
      const start=performance.now()
      const page=await readHistory(client,filter)
      assert.equal(page.items.length,filter.q?1:30)
      t.diagnostic('100k '+(filter.q?'search':'first')+' ms '+Math.round(performance.now()-start))
    }
  } finally { await client.query('ROLLBACK'); client.release() }
})

test('named relationships, batch ordering and concurrent changes are revision-safe',async()=>{
  const group = await api('service-categories','POST',{title:'Эпиляция '+suffix,parentId:null,position:0},null,201)
  const rates = await api('price-categories','POST',{title:'Зоны '+suffix,parentId:null,position:0},null,201)
  const person = await api('specialists','POST',{surname:'Петрова',given:'Кира',description:'',portraitId:null,
    videoAssetId:null,homePortrait:null,position:0,faceCenter:50,portraitWidth:2,specializationIds:[],branchIds:[]},null,201)
  const fields={title:'Лазерная эпиляция '+suffix,categoryId:group.id,position:1,medicalCode:'',description:'',
    summary:'',cardTitle:'',heroImageId:null,cardImageId:null,specialistIds:[],details:[],equipmentIds:[],
    homePosition:null,cataloguePosition:null,showPrice:true,priceCategoryIds:[],priceItemIds:[]}
  const page=await api('services','POST',fields,null,201)
  const after=await api('services/'+page.id,'PUT',{...fields,priceCategoryIds:[rates.id],specialistIds:[person.id]},page)
  const change=(await history({q:fields.title,action:'update'})).items[0]
  assert.deepEqual(change.details.map(x=>x.after).sort(),[rates.title,'Петрова Кира'].sort())
  const snapshot = await auditState(pool,'services',page.id)
  await api('price-categories/'+rates.id,'PUT',{title:'Другое название '+suffix,position:0,parentId:null},rates)
  const sameLinks = await describeChange(pool,'services',page.id,'services.update',snapshot)
  assert.deepEqual(sameLinks.details,[])
  const move=position=>fetch(origin+'/api/admin/v1/services/order',{method:'PATCH',
    headers:{authorization:owner,'content-type':'application/json'},
    body:JSON.stringify({rows:[{id:after.id,revision:after.revision,position}]})})
  const results=await Promise.all([move(5),move(6)])
  assert.deepEqual(results.map(r=>r.status).sort(),[200,412])
  const order=await history({q:fields.title,action:'order'})
  assert.equal(order.items.length,1)
  assert.equal(order.items[0].details[0].before,'1')
  assert.equal(order.items[0].details[0].after,results[0].ok?'5':'6')
})

test('only changed price alternatives and safe media facts are retained',async()=>{
  const title='Альтернативы '+suffix
  const option=amount=>({amount,oldAmount:null,amountMax:null,label:'За процедуру'})
  const item={title,description:'',medicalCode:'',durationMin:null,imageId:null,priceKind:'alternatives',
    options:[option(120000),option(190000)],placements:[],isNew:false,position:0}
  const original=await api('price-items','POST',item,null,201)
  await api('price-items/'+original.id,'PUT',{...item,options:[option(120000),option(200000)]},original)
  const change=(await history({q:title,action:'update'})).items[0]
  assert.equal(change.details.length,1)
  assert.equal(change.details[0].label,'Вариант 2 · Стоимость')
  assert.equal(change.details[0].before.replace(/\s/g,''),'1900₽')
  const review={author:'privateMarker',date:'2026-02-01',text:'privateMarker',rating:5,source:'manual',branchId:null,
    photos:[],video:null,status:'pending',serviceIds:[],specialistIds:[]}
  let row=await api('reviews','POST',review,null,201)
  for(const [vkVideo,note] of [['https://vkvideo.ru/video-12_34','Добавлено'],['https://vkvideo.ru/video-12_35','Заменено'],[null,'Удалено']]) {
    row=await api('reviews/'+row.id,'PUT',{...review,vkVideo},row)
    const result=await pool.query('SELECT changes FROM admin_audit WHERE entity_id=$1 AND new_revision=$2',[row.id,row.revision])
    assert.deepEqual(result.rows[0].changes.history.details,[{label:'Видео',note}])
    assert(!/privateMarker|vkvideo\.ru/.test(JSON.stringify(result.rows)))
  }
})

test('references distinguish namesakes and branches without a name',async()=>{
  const category = {title:'Уход '+suffix,parentId:null,position:0}
  const first = await api('service-categories','POST',category,null,201)
  const second = await api('service-categories','POST',category,null,201)
  const child = {...category,title:'Подкатегория '+suffix,parentId:first.id}
  const row = await api('service-categories','POST',child,null,201)
  await api('service-categories/'+row.id,'PUT',{...child,parentId:second.id},row)
  const change = (await history({q:child.title,action:'update'})).items[0]
  assert.deepEqual(change.details,[{label:'Основная категория',note:'Изменено'}])

  const branch = await api('branches','POST',{slug:randomUUID(),address:'privateMarker',
    phone:'+7 999 123 45 67',mapUrl:'https://example.invalid/'},null,201)
  const branchPublished = await api('branches/'+branch.id+'/status','PATCH',{status:'published'},branch)
  const data = {author:'privateMarker',date:'2026-02-01',text:'privateMarker',rating:5,source:'manual',
    branchId:null,photos:[],video:null,status:'pending',serviceIds:[],specialistIds:[]}
  const review = await api('reviews','POST',data,null,201)
  const saved = await api('reviews/'+review.id,'PUT',{...data,branchId:branch.id},review)
  const {rows:[event]} = await pool.query('SELECT changes FROM admin_audit WHERE new_revision=$1',[saved.revision])
  assert.deepEqual(event.changes.history.details,[{label:'Филиал',before:'Не указано',after:'Филиал без названия'}])
  assert(!JSON.stringify(event).includes('privateMarker'))
  await api('reviews/'+review.id,'DELETE',undefined,saved,204)
  await api('branches/'+branch.id,'DELETE',undefined,branchPublished,204)
})

test('moving an existing video cover changes the article and equipment history',async()=>{
  const body = await sharp({create:{width:80,height:80,channels:3,background:'#124578'}}).webp().toBuffer()
  const upload = await fetch(origin+'/api/admin/v1/media?purpose=article',{method:'POST',body,
    headers:{authorization:owner,'content-type':'application/octet-stream'}})
  assert.equal(upload.status,201)
  const {assetId:coverId} = await upload.json()
  const article = {title:'Обложки '+suffix,description:'Анонс',published:'2025-01-01',pinned:false,
    imageId:null,coverId:null,authorId:null,videoAssetId:null,previewId:null}
  const sections = blocks=>[{title:'Видеозаписи',blocks}]
  const initial = [{kind:'video',vk:'https://vkvideo.ru/video-12_34',coverId},
    {kind:'video',vk:'https://vkvideo.ru/video-12_35'}]
  const row = await api('articles','POST',{...article,sections:sections(initial)},null,201)
  const [a,b] = row.sections[0].blocks
  const moved = [{...a,coverId:null},{...b,coverId}]
  const updated = await api('articles/'+row.id,'PUT',{...article,sections:sections(moved)},row)
  const event = (await history({section:'articles',action:'update',q:article.title})).items[0]
  assert.deepEqual(event.details,[{label:'Обложки видео в статье',note:'Заменено'}])

  const machine = (await api('equipment')).items.find(item=>item.slug==='xingcet')
  const data = {tags:machine.tags,effect:machine.effect,serviceIds:machine.services.map(s=>s.id)}
  const path = 'equipment/'+machine.id
  let saved = await api(path,'PUT',{...data,clips:[a,b]},machine)
  try {
    saved = await api(path,'PUT',{...data,clips:moved},saved)
    const change = (await history({section:'equipment',action:'update',q:machine.title})).items[0]
    assert.deepEqual(change.details,[{label:'Обложки видео',note:'Заменено'}])
  } finally {
    await api(path,'PUT',{...data,clips:machine.clips},saved)
    await api('articles/'+row.id,'DELETE',undefined,updated,204)
  }
})

test('valid long titles, exact kopecks and sensitive title values',async()=>{
  const end = 'окончание '+suffix
  const title = ('я'.repeat(249)+'😀').padEnd(2000-end.length,'я')+end
  const fields = amount=>({title,description:'',medicalCode:'',durationMin:null,imageId:null,priceKind:'fixed',
    options:[{amount,oldAmount:null,amountMax:null,label:''}],placements:[],isNew:false,position:0})
  const item = await api('price-items','POST',fields(9007199254740987),null,201)
  await api('price-items/'+item.id,'PUT',fields(9007199254740988),item)
  const change = (await history({section:'price_items',q:end,action:'update'})).items[0]
  assert.equal(change.title,'я'.repeat(200)+'…'+title.slice(-49))
  assert.equal(change.details[0].before.replace(/\s/g,''),'90071992547409,87₽')
  assert.equal(change.details[0].after.replace(/\s/g,''),'90071992547409,88₽')

  for (const prefix of ['password=', 'Bearer ', 'example.invalid/file?X-Amz-Signature=']) {
    const category = await api('service-categories','POST',{title:prefix+'privateMarker',position:0,parentId:null},null,201)
    const {rows:[event]} = await pool.query('SELECT changes FROM admin_audit WHERE entity_id=$1',[category.id])
    assert.equal(event.changes.history.title,null)
    assert(!JSON.stringify(event).includes('privateMarker'))
  }
})
