import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import test from 'node:test'
import { chromium } from 'playwright'
import sharp from 'sharp'
import { auth, origin } from './admin-http.mjs'

test('Mini App and public website use the same published branch and gallery', async t => {
  const browser = await chromium.launch({ executablePath:process.env.REVIEWS_CHROMIUM_PATH })
  t.after(() => browser.close())
  const admin = await browser.newPage({ viewport:{ width:390, height:844 } })
  const site = await browser.newPage({ viewport:{ width:1440, height:900 } })
  const errors = []
  for (const page of [admin,site]) {
    page.setDefaultTimeout(6000)
    page.on('pageerror',error=>errors.push(error.message))
    await page.route('https://**',route=>route.abort())
  }
  await admin.addInitScript(initData => {
    window.Telegram = { WebApp:{ initData, colorScheme:'light', ready(){}, expand(){}, onEvent(){}, offEvent(){},
      BackButton:{show(){},hide(){},onClick(){},offClick(){}} } }
  },auth(1).slice(4))
  const slug = 'test-'+randomUUID()
  const address = 'Клиника '+slug.slice(-8)
  const button = name => admin.getByRole('button',{name,exact:true})
  const field = name => admin.getByLabel(name,{exact:true})
  const branch = () => fetch(origin+'/api/v1/branches/'+slug)
  const photo = async color => ({
    name:color+'.png',mimeType:'image/png',
    buffer:await sharp({create:{width:120,height:80,channels:3,background:color}}).png().toBuffer(),
  })
  await admin.goto(origin+'/admin/')
  await admin.locator('#contacts').click()
  await button('Добавить контакт').click()
  await field('Адрес').fill(address)
  await field('Адрес страницы').fill(slug)
  await field('Номер телефона').fill('+7 902 355 55 86')
  await field('Ссылка на карту').fill('https://yandex.ru/maps/')
  await admin.locator('summary').click()
  await field('Указать график работы').check()
  await field('Понедельник').fill('10:00–20:00')
  await field('Добавить фотографии').setInputFiles([await photo('red'),await photo('blue')])
  await admin.getByRole('dialog').getByRole('button', { name: 'Далее', exact: true }).click()
  await admin.getByRole('dialog').getByRole('button', { name: 'Применить', exact: true }).click()
  await admin.getByText('Фото загружены.',{exact:false}).waitFor()
  await button('Сохранить контакты').click()
  await button('Опубликовать').waitFor()
  assert.equal((await branch()).status,404)
  await button('Опубликовать').click()
  await button('Скрыть').waitFor()
  const first = await (await branch()).json()
  assert.equal(first.interiorPhotos.length,2)
  await field('Адрес').fill(address+' 14')
  await button('Фото 2 выше').click()
  await button('Сохранить контакты').click()
  await admin.getByText('Контакты сохранены.').waitFor()
  const updated = await (await branch()).json()
  assert.equal(updated.address,address+' 14')
  assert.deepEqual(updated.interiorPhotos,[...first.interiorPhotos].reverse())
  assert.ok(await admin.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  await site.goto(origin+'/contacts')
  await site.getByRole('button',{name:updated.address,exact:true}).first().click()
  const active = site.locator('.room-slide[aria-hidden=false] img')
  assert.equal(await active.getAttribute('src'),updated.interiorPhotos[0].url)
  await active.evaluate(img=>img.decode())
  await site.getByRole('button',{name:'Следующее фото'}).click()
  await site.waitForFunction(url=>document.querySelector('.room-slide[aria-hidden=false] img')?.getAttribute('src')===url,updated.interiorPhotos[1].url)
  await site.setViewportSize({width:390,height:844})
  await site.locator('.clinic-room-stage img[data-slot="2"]').waitFor()
  assert.equal(await site.locator('.clinic-room-stage img').count(),2)
  assert.ok(await site.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  await button('Скрыть').click()
  await button('Опубликовать').waitFor()
  assert.equal((await branch()).status,404)
  assert.equal((await fetch(origin+first.interiorPhotos[0].url)).status,404)
  await site.reload()
  await site.waitForLoadState('networkidle')
  assert.equal(await site.getByText(updated.address,{exact:true}).count(),0)
  admin.once('dialog',dialog=>dialog.accept())
  await button('Удалить контакт').click()
  await button('Добавить контакт').waitFor()
  assert.equal((await fetch(origin+'/api/admin/v1/branches/'+first.id,{headers:{authorization:auth(1)}})).status,404)
  assert.deepEqual(errors,[])
})
