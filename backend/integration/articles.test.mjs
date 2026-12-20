import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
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
  const edited = await request('PUT',draft,data)
  await request('PUT',draft,data,412)
  const first = await request('PATCH',edited,publish)
  const item = await read(first)
  assert.deepEqual(item.sections,sections)
  assert.equal(item.cover,item.image)
  assert.equal(item.video,null)
  assert.equal(item.author,null)
  assert.equal(item.published,data.published)
  assert.equal((await feed('?page=1')).pinned.id,first.id)
  assert.equal((await feed('?page=1')).items.some(x=>x.id===first.id),false)
  const secondData = {...data,title:'Вторая',published:'2025-02-01',coverId,videoAssetId,previewId:imageId}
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
  for (const url of [api+'/'+second.slug,origin+other.image,origin+other.video]) assert.equal((await fetch(url)).status,404)
  const hidden = await request('PATCH',future,{status:'hidden'})
  await request('DELETE',hidden,undefined,204)
  await request('DELETE',await request('GET',first),undefined,204)
})
