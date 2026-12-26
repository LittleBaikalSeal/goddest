import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import test from 'node:test'
import sharp from 'sharp'
import { auth, origin } from './admin-http.mjs'

const site = origin+'/api/v1/specialists'
function admin(path,method='GET',data,row,user=1) {
  const headers = {authorization:auth(user),'content-type':'application/json'}
  if (row) headers['if-match'] = '"'+row.revision+'"'
  return fetch(origin+'/api/admin/v1/'+path,{method,headers,body:JSON.stringify(data)})
}
async function result(response,status=200) {
  const data = await response.json()
  assert.equal(response.status,status,JSON.stringify(data))
  if (data.revision) assert.equal(response.headers.get('etag'),'"'+data.revision+'"')
  return data
}
test('specialist publication, media ownership, references, filtering and concurrent edits',async()=>{
  assert.equal((await fetch(origin+'/api/admin/v1/specialists')).status,401)
  assert.equal((await admin('specialists','POST',{},null,3)).status,403)
  const tag = await result(await admin('specializations','POST',{title:randomUUID()}),201)
  const branch = await result(await admin('branches','POST',{slug:randomUUID(),address:'Адрес',phone:'12345',mapUrl:'https://yandex.ru/maps/'}),201)
  const fields = {surname:'Фамилия',given:'Имя',description:'',portraitId:null,videoAssetId:null,homePortrait:null,
    position:0,faceCenter:50,portraitWidth:2,specializationIds:[tag.id],branchIds:[branch.id]}
  for (const invalid of [{surname:' '},{faceCenter:101},
    {practiceStartYear:1899},{practiceStartYear:new Date().getFullYear()+1},{isDoctor:'true'},
    {diplomaIds:[tag.id,tag.id]},{diplomaIds:[tag.id]},
    {portraitPlacements:{primary:{x:0,y:0,scale:500}}},
    {portraitPlacements:{catalogue:{x:0,y:-101,scale:100}}},
    {portraitPlacements:{unknown:{}}},{branchIds:[branch.id,branch.id]},{status:'published'}]) {
    assert.equal((await admin('specialists','POST',{...fields,...invalid})).status,422)
  }
  const created = await result(await admin('specialists','POST',fields),201)
  const path = 'specialists/'+created.id
  const url = site+'/'+created.id
  const publish = row => admin(path+'/status','PATCH',{status:'published'},row)
  assert.equal((await fetch(url)).status,404)
  assert.equal((await publish(created)).status,422)
  assert.equal((await admin(path,'DELETE')).status,428)
  assert.equal((await admin('specializations/'+tag.id,'DELETE',null,tag)).status,409)
  assert.equal((await admin('branches/'+branch.id,'DELETE',null,branch)).status,409)
  const upload = await result(await fetch(origin+'/api/admin/v1/media?purpose=portrait',{
    method:'POST',headers:{authorization:auth(1)},body:await sharp({create:{width:60,height:90,channels:4,background:'red'}}).png().toBuffer(),
  }),201)
  assert.deepEqual(created.portraitPlacements,{})
  const diploma = await result(await fetch(origin+'/api/admin/v1/media?purpose=card',{
    method:'POST',headers:{authorization:auth(1)},body:await sharp({create:{width:90,height:60,channels:4,background:'blue'}}).png().toBuffer(),
  }),201)
  const draft = {...fields,diplomaIds:[diploma.assetId],practiceStartYear:2000,isDoctor:true}
  assert.equal((await admin(path,'PUT',draft,created,2)).status,422)
  assert.equal((await admin(path,'PUT',{...draft,diplomaIds:[upload.assetId]},created)).status,422)
  const linked = await result(await admin(path,'PUT',draft,created))
  assert.deepEqual(linked.diplomaIds,draft.diplomaIds)
  const diplomaUrl = '/api/v1/media/specialists/'+created.id+'/'+diploma.assetId+'/image/1.webp'
  assert.equal((await fetch(origin+diplomaUrl)).status,404)
  // Older clients omit the new fields. Saving a portrait must preserve the gallery and practice data.
  fields.portraitPlacements={secondary:{x:-7.5,y:2,scale:115}}
  fields.portraitId=upload.assetId
  assert.equal((await admin(path,'PUT',fields,linked,2)).status,422)
  const edits = await Promise.all([1,2].map(()=>admin(path,'PUT',fields,linked)))
  assert.deepEqual(edits.map(r=>r.status).sort(),[200,412])
  const updated = await result(edits.find(r=>r.ok))
  const visible = await result(await publish(updated))
  const row = await result(await fetch(url))
  assert.deepEqual(row.portraitPlacements,fields.portraitPlacements)
  assert.deepEqual(row.tags,[tag.title])
  assert.deepEqual(row.diplomas,[diplomaUrl])
  assert.equal(row.practiceStartYear,2000)
  assert.equal(row.isDoctor,true)
  assert.equal(row.approximateStart,false)
  assert.equal(row.practiceSource,undefined)
  assert.equal(row.diplomaIds,undefined)
  assert.equal((await fetch(origin+diplomaUrl)).status,200)
  assert.deepEqual(row.branchIds,[])
  assert.equal(row.revision,undefined)
  assert.equal((await fetch(origin+row.portrait)).status,200)
  const byBranch = async()=> (await result(await fetch(site+'?branchId='+branch.id+'&specializationId='+tag.id))).items
  assert.deepEqual(await byBranch(),[])
  const publishedBranch = await result(await admin('branches/'+branch.id+'/status','PATCH',{status:'published'},branch))
  assert.deepEqual((await byBranch()).map(p=>p.id),[row.id])
  assert.equal((await admin(path,'PUT',{...fields,portraitId:null},visible)).status,422)
  const external = {...fields,vkVideo:'https://vk.com/video-12_34'}
  assert.equal((await admin(path,'PUT',{...fields,vkVideo:'https://example.org/video1_2'},visible)).status,422)
  const vk = await result(await admin(path,'PUT',external,visible))
  assert.equal((await result(await fetch(url))).video,'https://vkvideo.ru/video-12_34')
  const nonDoctor = await result(await admin(path,'PUT',{...external,isDoctor:false},vk))
  assert.equal((await result(await fetch(url))).video,null)
  const removed = await result(await admin(path,'PUT',{...fields,isDoctor:true,vkVideo:null},nonDoctor))
  assert.equal((await result(await fetch(url))).video,null)
  assert.equal((await admin(path,'DELETE',undefined,removed)).status,204)
  assert.equal((await fetch(origin+row.portrait)).status,404)
  assert.equal((await fetch(origin+diplomaUrl)).status,404)
  assert.equal((await admin('branches/'+branch.id,'DELETE',undefined,publishedBranch)).status,204)
  assert.equal((await admin('specializations/'+tag.id,'DELETE',undefined,tag)).status,204)
})
