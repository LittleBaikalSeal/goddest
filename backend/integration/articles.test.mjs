import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import test from 'node:test'
import sharp from 'sharp'
import { processVideo } from '../dist/features/media/video.js'
import { auth, media, origin } from './admin-http.mjs'

test('articles: sections, visibility, pin replacement, media and catalogue', async t => {
  const api = origin+'/api/v1/articles'
  const admin = origin+'/api/admin/v1/articles'
  const files = origin+'/api/admin/v1/media'
  const ids = []
  t.after(async () => {
    await media.pool.query('DELETE FROM articles WHERE id=ANY($1::uuid[])',[ids])
    await media.pool.query('DELETE FROM videos WHERE id=ANY($1::uuid[])',[ids])
  })
  async function request(method, row, data, expected=200) {
    const headers = { authorization:auth(1),'content-type':'application/json' }
    if (row) headers['if-match'] = '"'+row.revision+'"'
    const url = admin+(row ? '/'+row.id : '')+(method==='PATCH' ? '/status' : '')
    const res = await fetch(url,{headers,method,body:JSON.stringify(data)})
    const body = res.status===204 ? null : await res.json()
    assert.equal(res.status,expected,JSON.stringify(body))
    if (res.status===201) ids.push(body.id)
    return body
  }
  async function upload(body,purpose='article') {
    const res = await fetch(files+'?purpose='+purpose,{method:'POST',body,
      headers:{authorization:auth(1),'content-type':'application/octet-stream'}})
    assert.equal(res.status,purpose==='video'?202:201)
    return (await res.json()).assetId
  }
  const image = await sharp({create:{width:80,height:80,channels:3,background:'white'}}).webp().toBuffer()
  const imageId = await upload(image)
  const coverId = await upload(image)
  const videoAssetId = await upload(await readFile(new URL('../test/fixtures/review.mp4',import.meta.url)),'video')
  await processVideo(media,new AbortController().signal)
  const sections = [{title:'Один',blocks:[{kind:'text',text:'Текст'},{kind:'note',heading:'Важно',text:'Заметка'}]},
    {title:'Два',blocks:[{kind:'table',columns:['А','Б'],rows:[['1','2']]}]}]
  const data = {title:'Первая',description:'Анонс',published:'2025-01-01',pinned:true,sections,
    imageId,coverId:null,authorId:null,videoAssetId:null,previewId:null}
  const publish = {status:'published'}
  const read = async row => (await fetch(api+'/'+row.slug)).json()
  const feed = async query => (await fetch(api+query)).json()
  assert.equal((await fetch(admin)).status,401)
  await request('POST',null,{...data,sections:[]},422)
  await request('POST',null,{...data,sections:[{title:'Один',blocks:[{kind:'table',columns:['А'],rows:[['1','2']]}]}]},422)
  const draft = await request('POST',null,{...data,imageId:null},201)
  await request('PATCH',draft,publish,422)
  assert.equal((await fetch(api+'/'+draft.slug)).status,404)
  const category = randomUUID()
  const serviceIds = [randomUUID(),randomUUID()].sort()
  t.after(async () => {
    await media.pool.query('DELETE FROM services WHERE category_id=$1',[category])
    await media.pool.query('DELETE FROM service_categories WHERE id=$1',[category])
  })
  await media.pool.query("INSERT INTO service_categories(id,title,slug,status,published_at) VALUES($1,'Test',$1::uuid::text,'published',now())",[category])
  for (const id of serviceIds) await media.pool.query(
    "INSERT INTO services(id,title,slug,category_id,status,published_at) VALUES($1,'Test',$1::uuid::text,$2,'published',now())",[id,category])
  await request('PUT',draft,{...data,serviceIds:[...serviceIds,serviceIds[0]]},422)
  await request('PUT',draft,{...data,serviceIds:['00000000-0000-4000-8000-000000000000']},422)
  const edited = await request('PUT',draft,{...data,serviceIds})
  assert.deepEqual(edited.serviceIds,serviceIds)
  const catalogue = async () => (await (await fetch(origin+'/api/v1/catalogue')).json()).services
  assert.ok(!(await catalogue()).some(s => s.articleIds.includes(draft.id)))
  await request('PUT',draft,data,412)
  const first = await request('PATCH',edited,publish)
  assert.deepEqual(first.serviceIds,serviceIds)
  assert.equal((await catalogue()).filter(s => serviceIds.includes(s.id)).length,2)
  for (const service of await catalogue()) assert.equal(service.articleIds.includes(first.id),serviceIds.includes(service.id))
  const item = await read(first)
  assert.deepEqual(item.sections,sections)
  assert.equal(item.cover,item.image)
  assert.equal(item.video,null)
  assert.equal(item.author,null)
  assert.equal(item.published,data.published)
  assert.equal((await feed('?page=1')).pinned.id,first.id)
  assert.equal((await feed('?page=1')).items.some(x=>x.id===first.id),false)
  const secondData = {...data,serviceIds:[serviceIds[0]],title:'Вторая',published:'2025-02-01',coverId,videoAssetId,previewId:imageId}
  const second = await request('PATCH',await request('POST',null,secondData,201),publish)
  const other = await read(second)
  assert.notEqual(other.cover,other.image)
  assert.equal((await read(first)).pinned,false)
  assert.equal((await feed('?q=вТОрАя&page=1')).items[0].id,second.id)
  assert.equal((await feed('?page=1&pageSize=1&sort=oldest')).items.length,1)
  for (const url of [other.image,other.cover,other.video,other.preview]) assert.equal((await fetch(origin+url)).status,200)
  const grant = await fetch(files+'/'+videoAssetId+'/access',{method:'POST',headers:{authorization:auth(2)}})
  assert.equal(grant.status,200)
  assert.equal((await fetch(origin+(await grant.json()).url)).status,200)
  const future = await request('PUT',second,{...secondData,published:'2099-12-30'})
  assert.equal(future.upcoming,true)
  assert.ok(!(await catalogue()).some(s => s.articleIds.includes(second.id)))
  const linked = await request('GET',first)
  const detached = await request('PUT',linked,{...data,pinned:false,serviceIds:[]})
  assert.deepEqual(detached.serviceIds,[])
  assert.ok(!(await catalogue()).some(s => s.articleIds.includes(first.id)))
  await request('PUT',linked,{...data,serviceIds},412)
  for (const url of [api+'/'+second.slug,origin+other.image,origin+other.video]) assert.equal((await fetch(url)).status,404)
  const mixed = (...blocks) => ({...data,pinned:false,sections:[{title:'Один',blocks:[
    sections[0].blocks[0],...blocks,sections[0].blocks[1],
  ]}]})
  const video = {kind:'video',assetId:videoAssetId}
  const vk = {kind:'video',vk:'https://vk.com/video-12_34?list=1'}
  for (const invalid of [{...video,vk:vk.vk},{kind:'video',assetId:imageId},{kind:'video',videoId:randomUUID()},
    {kind:'video',vk:'https://example.org/video-12_34'}]) {
    await request('PUT',detached,mixed(invalid),422)
  }
  const imageBlock = {kind:'image',imageId:coverId,alt:'Фото'}
  const clips = await request('PUT',detached,mixed(video,imageBlock,vk))
  const [,local,photo,remote] = clips.sections[0].blocks
  ids.push(local.videoId,remote.videoId)
  assert.deepEqual(photo,imageBlock)
  const blocks = (await read(first)).sections[0].blocks
  assert.deepEqual(blocks.map(b=>b.kind),['text','video','image','video','note'])
  assert.equal(blocks[3].url,'https://vkvideo.ru/video-12_34')
  for (const b of blocks.slice(1,3)) assert.equal((await fetch(origin+b.url)).status,200)
  await request('PUT',detached,mixed(remote,local),412)
  const reordered = await request('PUT',clips,mixed(remote,local))
  assert.equal((await read(first)).sections[0].blocks[1].url,blocks[3].url)
  const shared = await request('PATCH',await request('POST',null,mixed(local),201),publish)
  await media.pool.query("UPDATE videos SET status='hidden' WHERE id=$1",[remote.videoId])
  await request('PUT',reordered,mixed(remote))
  assert.deepEqual((await read(first)).sections[0].blocks.map(b => b.kind),['text','note'])
  const primary = await request('PATCH',await request('POST',null,{...secondData,pinned:false},201),publish)
  const moved = await request('PUT',primary,mixed({kind:'video',videoId:primary.id}))
  assert.equal(moved.videoAssetId,null)
  assert.equal((await read(moved)).sections[0].blocks[1].url,
    '/api/v1/media/videos/'+primary.id+'/'+videoAssetId+'/playback/1.mp4')
  await request('DELETE',moved,undefined,204)
  assert.equal((await read(shared)).sections[0].blocks[1].url,blocks[1].url)
  assert.equal((await fetch(origin+blocks[1].url)).status,200)
  const paused = await request('PATCH',shared,{status:'hidden'})
  assert.equal((await fetch(origin+blocks[1].url)).status,404)
  await request('DELETE',paused,undefined,204)
  const hidden = await request('PATCH',future,{status:'hidden'})
  await request('DELETE',hidden,undefined,204)
  await request('DELETE',await request('GET',first),undefined,204)
})
