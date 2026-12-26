import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import test from 'node:test'
import sharp from 'sharp'
import { auth, media, origin } from './admin-http.mjs'

const api = origin + '/api/admin/v1/branches'
const site = origin + '/api/v1/branches'
const { pool } = media
const fields = {
  slug: randomUUID(), address: 'ул. Аблукова, д.14', name: 'Клиника', phone: '+7 (902) 355-55-86',
  mapUrl: 'https://yandex.ru/maps/?text=test', mapOid: '85798943070', latitude: 54.307123, longitude: 48.4,
  hours: { 1: [['10:00','13:00'],['14:00','20:00']], 2: [], 3: [], 4: [], 5: [], 6: [], 7: [] },
  directions: [{ title: 'Пешком', text: 'Прямо' }], entrance: 'Со двора', position: 2,
}

function admin(path='', method='GET', data, revision, user=1) {
  const headers = { Authorization: auth(user), 'Content-Type': 'application/json' }
  if (revision) headers['If-Match'] = '"' + revision + '"'
  return fetch(api + path, { method, headers, body: JSON.stringify(data) })
}
async function result(response, status=200) {
  const body = await response.json()
  assert.equal(response.status,status,JSON.stringify(body))
  if (body.revision) assert.equal(response.headers.get('etag'),'"'+body.revision+'"')
  return body
}

test('authorization precedes parsing, strict fields, valid map, coordinates and weekly intervals', async () => {
  const malformed = { method:'POST', headers:{'Content-Type':'application/json'}, body:'{' }
  assert.equal((await fetch(api,malformed)).status,401)
  assert.equal((await admin('','POST',fields,null,3)).status,403)
  malformed.headers.Authorization = auth(1)
  assert.equal((await fetch(api,malformed)).status,400)
  for (const invalid of [
    {slug:'abc/def'}, {address:'  '}, {phone:'123'}, {mapUrl:'javascript:void(0)'}, {mapUrl:'https://user@example.com'},
    {mapOid:'a'}, {latitude:91}, {longitude:null}, {hours:{...fields.hours,2:[['11:00','10:00']]}},
    {hours:{...fields.hours,4:[['11:00','12:00'],['11:59','17:00']]}}, {directions:[{title:'Пешком'}]},
    {extraPhones:['1']}, {extraPhones:['+79023555586']}, {telegramUrl:'https://t.me.evil.org/test'},
    {maxUrl:'javascript:void(0)'}, {whatsappUrl:'https://max.ru/test'}, {telegramUrl:'https://t.me/'},
    {position:-1}, {status:'published'}, {interiorPhotos:[]},
  ]) await result(await admin('','POST',{ ...fields,...invalid }),422)
})

test('CRUD, filters, optimistic updates, publication, stable slug and restricted deletion', async () => {
  const id = randomUUID()
  const path = '/' + id
  const contacts = { extraPhones:['+7 999 123 45 67'], telegramUrl:'https://t.me/test', maxUrl:'https://max.ru/join/test',
    whatsappUrl:'https://wa.me/79991234567' }
  const draft = await result(await admin('','POST',{ ...fields,id,...contacts }),201)
  assert.equal(draft.status,'draft')
  assert.deepEqual(draft.hours,fields.hours)
  assert.equal(draft.latitude,fields.latitude)
  assert.equal((await fetch(site+'/'+fields.slug)).status,404)
  const duplicate = await admin('','POST',{ ...fields,id,slug:randomUUID() })
  assert.equal(duplicate.status,409)
  assert.equal(duplicate.headers.get('location'),'/api/admin/v1/branches/'+id)
  assert.equal((await admin('','POST',fields)).status,409)
  const list = await result(await admin('?status=draft&q='+fields.slug))
  assert.deepEqual(list.items.map(b=>b.id),[id])
  assert.equal((await admin(path,'PUT',fields)).status,428)
  const attempts = await Promise.all(['One','Two'].map(name=>admin(path,'PUT',{...fields,name},draft.revision)))
  assert.deepEqual(attempts.map(r=>r.status).sort(),[200,412])
  const winner = await result(attempts.find(r=>r.ok))
  const stale = await result(attempts.find(r=>!r.ok),412)
  assert.equal(stale.error.currentRevision,winner.revision)
  const published = await result(await admin(path+'/status','PATCH',{status:'published'},winner.revision))
  assert.ok(published.slugLocked && published.publishedAt)
  const detail = await result(await fetch(site+'/'+fields.slug))
  assert.equal(detail.id,id)
  for (const [key,value] of Object.entries(contacts)) assert.deepEqual(detail[key],value)
  for (const key of ['revision','status','slugLocked','createdAt','updatedAt']) assert.ok(!(key in detail))
  assert.ok((await result(await fetch(site))).items.some(b=>b.id===id))
  const hidden = await result(await admin(path+'/status','PATCH',{status:'hidden'},published.revision))
  assert.equal((await fetch(site+'/'+fields.slug)).status,404)
  assert.equal((await result(await admin(path,'PUT',{...fields,slug:randomUUID()},hidden.revision),409)).error.code,'SLUG_LOCKED')
  await pool.query("INSERT INTO reviews(author,body,manual_provider,reviewed_at,branch_id) VALUES ('Test','Text','manual',now(),$1)",[id])
  const blocked = await result(await admin(path,'DELETE',undefined,hidden.revision),409)
  assert.equal(blocked.error.fields.reviews,1)
  await pool.query('DELETE FROM reviews WHERE branch_id=$1',[id])
  assert.equal((await admin(path,'DELETE',undefined,hidden.revision)).status,204)
  assert.equal((await admin(path)).status,404)
  assert.equal((await pool.query("SELECT FROM admin_audit WHERE entity_id=$1 AND entity='branch'",[id])).rowCount,5)
})

test('ordered gallery, atomic rejection, visibility, shared images and last unlink grace period', async () => {
  const photo = await sharp({create:{width:40,height:30,channels:3,background:'blue'}}).png().toBuffer()
  async function upload(purpose, user=1) {
    return (await result(await fetch(origin+'/api/admin/v1/media?purpose='+purpose,{
      method:'POST',headers:{Authorization:auth(user)},body:photo,
    }),201)).assetId
  }
  const [a,b] = await Promise.all([upload('interior'),upload('interior')])
  const wrong = await upload('work')
  const other = await upload('interior',2)
  const data = {...fields,slug:randomUUID()}
  const branch = await result(await admin('','POST',data),201)
  const path = '/'+branch.id
  const save = (assetIds,revision) => admin(path+'/media','PUT',{assetIds},revision)
  const initial = await result(await save([a,b],branch.revision))
  assert.notEqual(initial.revision,branch.revision)
  for (const invalid of [[a,a],[b,randomUUID()],[wrong],[other]]) {
    await result(await save(invalid,initial.revision),422)
  }
  assert.deepEqual(await result(await admin(path)),initial)
  const preview = initial.interiorPhotos[0].url
  assert.equal((await fetch(origin+preview)).status,401)
  assert.equal((await fetch(origin+preview,{headers:{Authorization:auth(2)}})).status,200)
  assert.equal((await fetch(origin+preview.replace('/image','/original'),{headers:{Authorization:auth(2)}})).status,404)
  const unchanged = await result(await save([a,b],initial.revision))
  assert.equal(unchanged.revision,initial.revision)
  const reordered = await result(await save([b,a],initial.revision))
  assert.equal((await save([],initial.revision)).status,412)
  const updated = await result(await admin(path,'PUT',{...data,address:'Новый адрес'},reordered.revision))
  assert.deepEqual(updated.interiorPhotos.map(p=>p.id),[b,a])
  const visible = await result(await admin(path+'/status','PATCH',{status:'published'},updated.revision))
  const { interiorPhotos } = await result(await fetch(site+'/'+data.slug))
  assert.deepEqual(interiorPhotos.map(p=>p.id),[b,a])
  const url = origin+interiorPhotos[0].url
  assert.equal((await fetch(url)).status,200)
  const second = await result(await admin('','POST',{...data,slug:randomUUID()}),201)
  const shared = await result(await admin('/'+second.id+'/media','PUT',{assetIds:[b]},second.revision,2))
  const detached = await result(await save([a],visible.revision))
  assert.equal((await fetch(url)).status,404)
  const expiry = async id => (await pool.query('SELECT expires_at FROM media_assets WHERE id=$1',[id])).rows[0].expires_at
  assert.equal(await expiry(b),null)
  assert.equal((await admin('/'+second.id,'DELETE',undefined,shared.revision)).status,204)
  assert.ok(await expiry(b))
  assert.equal((await admin(path,'DELETE',undefined,detached.revision)).status,204)
  assert.ok(await expiry(a))
})

test('review sources prevent deleting a referenced branch', async () => {
  const branch = await result(await admin('', 'POST', { ...fields, slug: randomUUID() }), 201)
  await pool.query("INSERT INTO review_sources(provider,organization_key,branch_id) VALUES('yandex',$1,$2)",[String(Date.now()),branch.id])
  const error = await result(await admin('/'+branch.id, 'DELETE', undefined, branch.revision), 409)
  assert.equal(error.error.fields.reviewSources,1)
  await pool.query('DELETE FROM review_sources WHERE branch_id=$1',[branch.id])
  assert.equal(error.error.code, 'IN_USE')
  await pool.query('DELETE FROM branches WHERE id=$1', [branch.id])
})
