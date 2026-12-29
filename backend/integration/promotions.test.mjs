import assert from 'node:assert/strict'
import test from 'node:test'
import {randomUUID} from 'node:crypto'
import sharp from 'sharp'
import { auth, media, origin } from './admin-http.mjs'

test('promotion publication, clinic dates, prices, optional hero, order and visibility', async t => {
  const api = origin + '/api/v1/promotions'
  const admin = origin + '/api/admin/v1/promotions'
  const request = async (path, method, data, current, expected = 200) => {
    const headers = { authorization: auth(1), 'content-type': 'application/json' }
    if (current) headers['if-match'] = '"' + current.revision + '"'
    const response = await fetch(admin + path, { method, headers, body: JSON.stringify(data) })
    const body = response.status === 204 ? null : await response.json()
    assert.equal(response.status, expected, JSON.stringify(body))
    return body
  }
  async function upload(background) {
    const image = await sharp({create:{width:100,height:90,channels:3,background}}).webp().toBuffer()
    const result = await fetch(origin + '/api/admin/v1/media?purpose=card', {
      method:'POST', headers:{authorization:auth(1),'content-type':'application/octet-stream'}, body:image,
    })
    assert.equal(result.status,201)
    return (await result.json()).assetId
  }
  const ids = []
  t.after(() => media.pool.query('DELETE FROM promotions WHERE id=ANY($1::uuid[])',[ids]))
  const today = new Date().toLocaleDateString('sv-SE',{ timeZone:'Europe/Ulyanovsk' })
  const data = { title:'Акция',cardTitle:null,description:'Описание',amount:12345,oldAmount:15000,
    imageId:null,heroImageId:null,position:0,startsOn:today,expires:today }
  assert.equal((await fetch(admin)).status,401)
  const service = randomUUID()
  await media.pool.query("INSERT INTO services(id,slug,title) VALUES ($1,$1::uuid::text,'Test')",[service])
  t.after(() => media.pool.query('DELETE FROM services WHERE id=$1',[service]))
  await request('','POST',{ ...data,serviceIds:[service,service] },null,422)
  await request('','POST',{ ...data,serviceIds:[randomUUID()] },null,422)
  await request('','POST',{ ...data,oldAmount:12345 },null,422)
  await request('','POST',{ ...data,expires:'2000-01-01' },null,422)
  const draft = await request('','POST',{...data,serviceIds:[service]},null,201)
  assert.deepEqual(draft.serviceIds,[service])
  ids.push(draft.id)
  const path = '/' + draft.id
  const publish = {status:'published'}
  await request(path+'/status','PATCH',publish,draft,422)
  const imageId = await upload('red')
  const heroImageId = await upload('green')
  const noStart = await request(path,'PUT',{...data,imageId,startsOn:null},draft)
  await request(path+'/status','PATCH',publish,noStart,422)
  const updated = await request(path,'PUT',{...data,imageId},noStart)
  const {rows:[change]}=await media.pool.query('SELECT changes FROM admin_audit WHERE new_revision=$1',[updated.revision])
  assert.deepEqual(change.changes.history.details,[{label:'Начало акции',before:'Не указано',after:today.split('-').reverse().join('.')}])
  await request(path,'PUT',data,noStart,412)
  const detail = api+'/'+updated.slug
  const listed = async () => (await (await fetch(api)).json()).items.find(p=>p.id===draft.id)
  const invisible = async () => {
    assert.equal((await fetch(detail)).status,404)
    assert.equal(await listed(),undefined)
  }
  await invisible()
  const live = await request(path+'/status','PATCH',publish,updated)
  const row = await listed()
  assert.deepEqual(row.serviceIds,[])
  assert.equal(row.hasServiceLinks,true)
  await media.pool.query("UPDATE services SET status='published',published_at=now() WHERE id=$1",[service])
  assert.deepEqual((await listed()).serviceIds,[service])
  await media.pool.query("UPDATE services SET status='hidden' WHERE id=$1",[service])
  assert.equal(row.image,row.heroImage)
  assert.equal(row.amount,12345)
  assert.equal(row.expires,today)
  assert.equal(row.startsOn,today)
  assert.equal(row.revision,undefined)
  assert.deepEqual(await (await fetch(detail)).json(),row)
  const dates = await media.pool.query(`SELECT starts_at=$2::date::timestamp AT TIME ZONE 'Europe/Ulyanovsk' AND
    ends_at=($2::date+1)::timestamp AT TIME ZONE 'Europe/Ulyanovsk' AS valid FROM promotions WHERE id=$1`,[row.id,today])
  assert(dates.rows[0].valid)
  const withHero = await request(path,'PUT',{...data,imageId,heroImageId,expires:null,serviceIds:[]},live)
  assert.equal((await listed()).hasServiceLinks,false)
  const hero = (await listed()).heroImage
  assert.notEqual(hero,row.image)
  for (const url of [row.image,hero]) assert.equal((await fetch(origin+url)).status,200)
  const expired = await request(path,'PUT',{...data,imageId,heroImageId,startsOn:'2020-01-01',expires:'2020-01-31'},withHero)
  assert(expired.expired)
  await invisible()
  for (const url of [row.image,hero]) assert.equal((await fetch(origin+url)).status,404)
  const preview = origin+'/api/admin/v1/media/'+imageId+'/image'
  assert.equal((await fetch(preview,{headers:{authorization:auth(2)}})).status,200)
  const future = await request(path,'PUT',{...data,imageId,startsOn:'2099-12-01',expires:null},expired)
  assert(future.upcoming)
  await invisible()
  const order = {rows:[{id:row.id,revision:future.revision,position:7}]}
  const moved = (await request('/order','PATCH',order)).items.find(p=>p.id===row.id)
  assert.equal(moved.position,7)
  const hidden = await request(path+'/status','PATCH',{status:'hidden'},moved)
  await request(path,'DELETE',undefined,hidden,204)
  await request(path,'GET',undefined,null,404)
})
