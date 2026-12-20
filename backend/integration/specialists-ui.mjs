import { execFileSync } from 'node:child_process'
import { processVideo } from '../dist/features/media/video.js'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import test from 'node:test'
import { chromium } from 'playwright'
import sharp from 'sharp'
import { auth, origin, media } from './admin-http.mjs'

test('Specialist editor, video, carousel and mobile catalogue', async t => {
  const browser = await chromium.launch({ executablePath:process.env.REVIEWS_CHROMIUM_PATH })
  t.after(() => browser.close())
  const admin = await browser.newPage({ viewport:{ width:390, height:844 } })
  const site = await browser.newPage({ viewport:{ width:1440, height:900 } })
  const errors = []
  for (const page of [admin,site]) {
    page.setDefaultTimeout(6000)
    page.on('pageerror',error=>errors.push(error.message))
    await page.route(/^https:/,route=>route.abort())
  }
  await admin.addInitScript(initData => {
    window.Telegram = { WebApp:{ initData, colorScheme:'light', ready(){}, expand(){}, onEvent(){}, offEvent(){},
      BackButton:{show(){},hide(){},onClick(){},offClick(){}} } }
  },auth(1).slice(4))
  const surname = 'Тест'+randomUUID().slice(0,6)
  const button = name => admin.getByRole('button',{name,exact:true})
  const field = name => admin.getByLabel(name,{exact:true})
  const publicRow = async () => (await (await fetch(origin+'/api/v1/specialists?q='+surname)).json()).items[0]
  await admin.goto(origin+'/admin/')
  await admin.locator('#specialists').click()
  await button('Добавить специалиста').click()
  await field('Фамилия').fill(surname)
  await field('Имя и отчество').fill('Мария')
  await field('Описание').fill('Описание')
  const portrait = async color => ({
    name:'photo.png',mimeType:'image/png',
    buffer:await sharp({create:{width:80,height:120,channels:4,background:color}}).png().toBuffer(),
  })
  await field('Портрет').setInputFiles(await portrait('blue'))
  await admin.getByText('Файл готов.',{exact:false}).waitFor()
  await admin.locator('img[alt="Портрет"]').evaluate(img=>img.decode())
  const buffer = execFileSync('ffmpeg',['-loglevel','error','-f','lavfi','-i','color=blue:s=320x240:d=1',
    '-c:v','libx264','-movflags','frag_keyframe+empty_moov','-f','mp4','pipe:1'])
  const uploaded = admin.waitForResponse(r=>r.url().includes('purpose=video'))
  await field('Видео').setInputFiles({name:'clip.mp4',mimeType:'video/mp4',buffer})
  const response = await uploaded
  assert.equal(response.status(),202,await response.text())
  await processVideo(media,new AbortController().signal)
  await button('Посмотреть видео').click()
  await admin.locator('video').waitFor()
  await button('Сохранить').click()
  await button('Опубликовать').waitFor()
  assert.equal(await publicRow(),undefined)
  await button('Опубликовать').click()
  const actions = admin.locator('summary').filter({hasText:'Другие действия'})
  await actions.waitFor()
  const first = await publicRow()
  assert.ok(first.video)
  const range = await fetch(origin+first.video,{headers:{Range:'bytes=0-31'}})
  assert.equal(range.status,206)
  assert.equal((await range.arrayBuffer()).byteLength,32)
  await field('Имя и отчество').fill('Мария Ивановна')
  await field('Портрет').setInputFiles(await portrait('green'))
  await admin.getByText('Файл готов.',{exact:false}).waitFor()
  await button('Сохранить').click()
  await admin.getByText('Карточка сохранена.').waitFor()
  const row = await publicRow()
  assert.equal(row.given,'Мария Ивановна')
  assert.notEqual(first.portrait,row.portrait)
  assert.equal((await fetch(origin+first.portrait)).status,404)
  assert.ok(await admin.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  await site.goto(origin+'/specialists')
  await site.getByText(surname,{exact:false}).first().waitFor()
  await site.locator('.specialist-primary').first().evaluate(img=>img.decode())
  await site.getByRole('button',{name:'Открыть видео специалиста'}).click()
  await site.locator('dialog[open] video').waitFor()
  await site.getByRole('button',{name:'Закрыть',exact:true}).click()
  const next = site.getByRole('button',{name:'Следующий специалист'})
  if (await next.count()) {
    await next.click()
    await site.getByText(surname,{exact:false}).first().waitFor({state:'hidden'})
  }
  await site.setViewportSize({width:390,height:844})
  await site.locator('.specialist-showcase .specialist-home-header h3').filter({hasText:surname}).waitFor()
  assert.ok(await site.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  await actions.click()
  await button('Снять с публикации').click()
  await admin.getByRole('dialog').getByRole('button',{name:'Снять с публикации'}).click()
  await button('Опубликовать').waitFor()
  assert.equal(await publicRow(),undefined)
  for (const url of [row.portrait,row.video]) assert.equal((await fetch(origin+url)).status,404)
  await button('Убрать видео').click()
  await button('Сохранить').click()
  await admin.getByText('Карточка сохранена.').waitFor()
  await button('Удалить').click()
  await admin.getByRole('dialog').getByRole('button',{name:'Удалить'}).click()
  await button('Добавить специалиста').waitFor()
  assert.equal((await fetch(origin+'/api/admin/v1/specialists/'+row.id,{headers:{authorization:auth(1)}})).status,404)
  assert.deepEqual(errors,[])
})
