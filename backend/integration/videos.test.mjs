import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { readFile, readdir } from 'node:fs/promises'
import test from 'node:test'
import { chromium } from 'playwright'
import sharp from 'sharp'
import { processVideo } from '../dist/features/media/video.js'
import { auth, media, origin } from './admin-http.mjs'

const api = origin + '/api/admin/v1/'
const vk = 'https://vkvideo.ru/video-12_34'
const movie = await readFile(new URL('../test/fixtures/review.mp4',import.meta.url))
const button = (root,name) => root.getByRole('button',{name,exact:true})
const processNext = (storage = media.storage) => processVideo({...media,storage},new AbortController().signal)

async function request(path,method='GET',data,row,status=200,uid=1) {
  const headers = {authorization:auth(uid),'content-type':'application/json'}
  if (row) headers['if-match'] = '"'+row.revision+'"'
  const response = await fetch(api+path,{method,headers,body:JSON.stringify(data)})
  const result = await response.json()
  assert.equal(response.status,status,method+' '+path+' '+(result.error?.code ?? ''))
  return result
}
async function upload(data,purpose,status=201) {
  const res = await fetch(api+'media?purpose='+purpose,{method:'POST',headers:{authorization:auth(1)},body:data})
  assert.equal(res.status,status)
  return (await res.json()).assetId
}

test('video worker lease, retries, authorization and temporary files',async () => {
  const editor = 'equipment:'+randomUUID()+':1'
  const jobs = 'media/video-jobs?editor='+editor
  const id = await upload(movie,'video&editor='+editor,202)
  const job = async () => (await request(jobs)).items[0]
  assert.equal((await fetch(api+jobs)).status,401)
  assert.deepEqual((await request(jobs,'GET',undefined,null,200,2)).items,[])
  assert.equal((await job()).phase,'queued')
  const broken = {async getObject(){throw new Error('test outage')}}
  for (let i=0;i<3;i++) {
    await media.pool.query('UPDATE media_assets SET next_attempt_at=now() WHERE id=$1',[id])
    await processNext(broken)
  }
  const failed = await job()
  assert.equal(failed.phase,'failed')
  const retry = 'media/'+id+'/retry'
  await request(retry,'POST',{},failed,404,2)
  await request(retry,'POST',{},failed,202)
  await request(retry,'POST',{},failed,412)
  const storage = Object.create(media.storage)
  storage.getObject = async (...args) => {
    assert.equal((await job()).phase,'processing')
    assert.equal(await processNext(),undefined)
    return media.storage.getObject(...args)
  }
  await processNext(storage)
  assert.equal((await job()).phase,'ready')
  assert.deepEqual(await readdir(media.tmpDir),[])
})

test('both video sources, placement covers, reopen, pending replacement and unlink in Mini App',async t => {
  const image = await sharp({create:{width:120,height:150,channels:3,background:'blue'}}).webp().toBuffer()
  const portraitId = await upload(image,'portrait')
  const imageId = await upload(image,'article')
  const coverId = await upload(image,'article')
  const title = 'Видео '+randomUUID().slice(0,8)
  const browser = await chromium.launch({executablePath:process.env.REVIEWS_CHROMIUM_PATH})
  t.after(()=>browser.close())
  const page = await browser.newPage({viewport:{width:390,height:844},reducedMotion:'reduce'})
  page.setDefaultTimeout(7500)
  let embeds = 0
  await page.route(/^https:/,route=>{
    if (route.request().url().startsWith('https://vkvideo.ru/video_ext.php')) {
      embeds++
      return route.fulfill({contentType:'text/html',body:'VK fixture'})
    }
    return route.abort()
  })
  await page.addInitScript(initData=>{
    window.Telegram={WebApp:{initData,colorScheme:'light',ready(){},expand(){},onEvent(){},offEvent(){},
      BackButton:{show(){},hide(){},onClick(){},offClick(){}}}}
  },auth(1).slice(4))
  const doctor = {surname:title,given:'Имя',portraitId,position:0,description:'',homePortrait:null,
    isDoctor:true,faceCenter:50,portraitWidth:2,specializationIds:[],branchIds:[]}
  const review = {author:title,date:'2026-01-02',branchId:null,rating:5,source:'manual',text:'Отзыв',
    photos:[],status:'published',serviceIds:[],specialistIds:[]}
  const article = {title,description:'Анонс',published:'2025-01-01',pinned:false,imageId,coverId:null,authorId:null}
  const device = (await request('equipment')).items.find(item=>item.slug==='clion')
  const deviceFields = {tags:device.tags,effect:device.effect,serviceIds:device.services.map(s=>s.id)}
  const cases = [
    ['specialists', (vkVideo,videoAssetId,videoCoverId)=>({...doctor,vkVideo,videoAssetId,videoCoverId})],
    ['reviews', (vkVideo,video,videoCoverId)=>({...review,video,vkVideo,videoCoverId})],
    ['articles', (vkVideo,videoAssetId,previewId,clips)=>({...article,vkVideo,videoAssetId,previewId,
      sections:[{title:'Раздел',blocks:[{kind:'text',text:'Текст'},...clips]}]})],
    ['equipment', (_vk,_file,_cover,clips)=>({...deviceFields,clips})],
  ]
  for (const [section,fields] of cases) await t.test(section,async () => {
    function payload(link=null,id=null) {
      const clips = link || id ? [{kind:'video',coverId,...(link?{vk:link}:{assetId:id})}] : []
      return fields(link,id,clips.length?coverId:null,clips)
    }
    const equipment = section==='equipment'
    const articles = section==='articles'
    const seed = payload('https://vk.com/video-12_34')
    if (section==='specialists') await request(section,'POST',{...seed,isDoctor:false},null,422)
    let row = equipment ? await request(section+'/'+device.id,'PUT',seed,device)
      : await request(section,'POST',section==='reviews'?{...seed,id:randomUUID()}:seed,null,201)
    const path = section+'/'+row.id
    if (row.status==='draft') row=await request(path+'/status','PATCH',{status:'published'},row)
    async function published(){
      const res = await fetch(origin+'/api/v1/'+section+(articles?'/'+row.slug:''))
      assert.equal(res.status,200)
      const json = await res.json()
      const item = articles?json:json.items.find(v=>v.id===row.id)
      if (equipment) return item.videos
      if (!item.video) return []
      if (articles) return [{url:item.video,cover:item.preview},...item.sections[0].blocks.filter(b=>b.kind==='video')]
      return [section==='reviews'?item.video:{url:item.video,cover:item.videoCover}]
    }
    const initial = await published()
    assert.equal(initial.length,articles?2:1)
    for (const video of initial) {
      assert.equal(video.url,vk)
      assert.equal((await fetch(origin+video.cover)).status,200)
    }
    await request(path,'PUT',payload('https://example.org/video1_2'),row,422)
    const editors = page.locator('[data-video-editor]')
    async function open(){
      await page.goto(origin+'/admin/')
      await page.locator('#'+section).click()
      if (equipment) await button(page,device.title).click()
      else await button(page.locator('.admin-item').filter({hasText:title}),'Редактировать').click()
      if (articles) await page.locator('summary').filter({hasText:'Видео публикации'}).click()
      await editors.first().waitFor()
      assert.equal(await editors.count(),initial.length)
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
    }
    async function playPublic(external) {
      const prior = embeds
      const route = section==='reviews' ? '/reviews' : '/'+section+'/'+(equipment?device.slug:articles?row.slug:row.id)
      await page.goto(origin+route)
      if (section==='reviews') await button(page,'Открыть отзыв: '+title).click()
      const selectors = {specialists:['.specialist-video button'],reviews:['.review-player button'],
        articles:['.publication-play','.publication-clip'],equipment:['.equipment-clip']}
      for (const [i,selector] of selectors[section].entries()) {
        const play = page.locator(selector).first()
        await play.waitFor()
        assert.equal(embeds,prior+(external?i:0))
        await play.click()
        if (external) {
          await page.locator('dialog.video-dialog iframe').waitFor()
          await page.waitForLoadState('load')
          assert.equal(embeds,prior+i+1)
        } else {
          await page.locator('dialog.video-dialog video').evaluate(video=>video.play())
          await page.waitForFunction(()=>document.querySelector('dialog.video-dialog video')?.currentTime>0)
        }
        await button(page,'Закрыть видео').click()
      }
    }
    await playPublic(true)
    const before = embeds
    await open()
    const ids=[]
    for (const editor of await editors.all()) {
      await editor.locator('img[alt="Обложка видео"]').waitFor()
      assert.equal(await button(editor,'Ссылка VK Видео').getAttribute('aria-pressed'),'true')
      assert.equal(embeds,before+ids.length)
      await button(editor,'Предпросмотр видео').click()
      await page.locator('dialog iframe').waitFor()
      await page.waitForLoadState('load')
      await button(page,'Закрыть видео').click()
      await button(editor,'Загрузить с устройства').click()
      const response = page.waitForResponse(r=>r.url().startsWith(api+'media?') && r.request().method()==='POST')
      await editor.locator('input[accept^="video"]').setInputFiles({name:'sample.mp4',mimeType:'video/mp4',buffer:movie})
      const uploaded = await response
      assert.equal(uploaded.status(),202)
      ids.push((await uploaded.json()).assetId)
      await editor.getByText(/В очереди на обработку/).waitFor()
    }
    assert.equal(embeds,before+ids.length)
    await request(path,'PUT',payload(null,ids[0]),row,422)
    assert.deepEqual(await published(),initial)
    await open()
    await editors.first().getByText(/В очереди на обработку/).waitFor()
    await page.goto('about:blank')
    for (const id of ids) {
      await processNext()
      assert.equal((await request('media/'+id)).phase,'ready')
      assert.equal((await fetch(api+'media/'+id+'/original')).status,401)
    }
    assert.deepEqual(await published(),initial)
    await open()
    for (const editor of await editors.all()) {
      await button(editor,'Посмотреть ролик').click()
      await page.locator('dialog video').evaluate(video=>video.play())
      await page.waitForFunction(()=>document.querySelector('dialog video')?.currentTime>0)
      await button(page,'Закрыть видео').click()
      await button(editor,'Использовать видео').click()
    }
    const saved = page.waitForResponse(r=>r.url()===api+path && r.request().method()==='PUT')
    await button(page,'Сохранить').click()
    const response = await saved
    assert.equal(response.status(),200)
    row=await response.json()
    await open()
    for (const editor of await editors.all()) {
      assert.equal(await button(editor,'Загрузить с устройства').getAttribute('aria-pressed'),'true')
    }
    const files = await published()
    assert.equal(files.length,ids.length)
    for (const [i,v] of files.entries()) {
      assert.ok(v.url.includes(ids[i]))
      assert.ok(v.cover.includes(coverId))
      assert.equal((await fetch(origin+v.url,{headers:{Range:'bytes=0-9'}})).status,206)
    }
    await playPublic(false)
    await open()
    for (const editor of await editors.all()) {
      await button(editor,'Ссылка VK Видео').click()
      await editor.locator('input[type=url]').fill('https://vk.com/video-12_34')
      const poster = page.waitForResponse(r=>r.url().startsWith(api+'media?purpose=article'))
      await editor.getByLabel('Заменить обложку видео',{exact:true}).setInputFiles({name:'poster.webp',mimeType:'image/webp',buffer:image})
      await button(page.locator('dialog[open]'),'Применить').click()
      assert.equal((await poster).status(),201)
    }
    const changed = page.waitForResponse(r=>r.url()===api+path && r.request().method()==='PUT')
    await button(page,'Сохранить').click()
    assert.equal((await changed).status(),200)
    const replacement = await published()
    assert.equal(replacement.length,initial.length)
    for (const v of replacement) {
      assert.equal(v.url,vk)
      assert.ok(!v.cover.includes(coverId))
      assert.equal((await fetch(origin+v.cover)).status,200)
    }
    await open()
    for (const editor of (await editors.all()).reverse()) {
      await button(editor,'Убрать видео').click()
      if (articles && await page.locator('dialog.admin-dialog[open]').count()) {
        await button(page.locator('dialog.admin-dialog[open]'),'Удалить').click()
      }
    }
    const detached = page.waitForResponse(r=>r.url()===api+path && r.request().method()==='PUT')
    await button(page,'Сохранить').click()
    assert.equal((await detached).status(),200)
    assert.deepEqual(await published(),[])
    for (const v of [...initial,...replacement]) assert.equal((await fetch(origin+v.cover)).status,404)
  })
})
