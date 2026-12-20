import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import test from 'node:test'
import { chromium } from 'playwright'
import sharp from 'sharp'
import { auth, origin } from './admin-http.mjs'

const api = origin+'/api/admin/v1/'
async function save(path,data,row) {
  const headers = {authorization:auth(1),'Content-Type':'application/json'}
  if (row) headers['If-Match'] = '"'+row.revision+'"'
  const response = await fetch(api+path,{method:row?'PATCH':'POST',headers,body:JSON.stringify(data)})
  assert.ok(response.ok)
  return response.json()
}
async function create(color) {
  const response = await fetch(api+'media?purpose=portrait',{method:'POST',headers:{authorization:auth(1)},
    body:await sharp({create:{width:160,height:250,channels:4,background:color}}).png().toBuffer()})
  const {assetId} = await response.json()
  const row = await save('specialists',{surname:'Портрет'+randomUUID().slice(0,4),given:'Мария',description:'',
    portraitId:assetId,videoAssetId:null,homePortrait:null,position:0,faceCenter:45,portraitWidth:2,
    specializationIds:[],branchIds:[]})
  return save('specialists/'+row.id+'/status',{status:'published'},row)
}
async function geometry(locator) {
  return locator.evaluate(async img=>{
    img.loading='eager'
    await img.decode()
    await img.ownerDocument.fonts.ready
    const a=img.getBoundingClientRect(), b=img.parentElement.getBoundingClientRect()
    return [a.x-b.x,a.y-b.y,a.width,a.height,b.width,b.height].map(Math.round)
  })
}

test('mouse, touch, independent portrait views, site geometry and reset',async t=>{
  const second = await create('red')
  const first = await create('green')
  const browser = await chromium.launch({executablePath:process.env.REVIEWS_CHROMIUM_PATH})
  t.after(async()=>{
    await browser.close()
    for (const p of [first,second]) {
      const url=api+'specialists/'+p.id
      const headers={authorization:auth(1)}
      const row=await (await fetch(url,{headers})).json()
      await fetch(url,{method:'DELETE',headers:{...headers,'If-Match':'"'+row.revision+'"'}})
    }
  })
  const admin = await browser.newPage({viewport:{width:390,height:844},hasTouch:true})
  const site = await browser.newPage({viewport:{width:390,height:844}})
  const errors = []
  for (const page of [admin,site]) {
    page.setDefaultTimeout(7500)
    page.on('pageerror',error=>errors.push(error.message))
    await page.route(/^https:/,route=>route.abort())
  }
  await admin.addInitScript(initData=>{
    window.Telegram={WebApp:{initData,ready(){},expand(){},onEvent(){},offEvent(){},
      BackButton:{show(){},hide(){},onClick(){},offClick(){}}}}
  },auth(1).slice(4))
  const button = name=>admin.getByRole('button',{name,exact:true}).first()
  const open = async()=>{
    await admin.goto(origin+'/admin/')
    await admin.locator('#specialists').click()
    await button('Редактировать').click()
    await button('Настроить портрет').click()
  }
  const canvas = admin.getByRole('group',{name:'Положение портрета'})
  const frame = admin.frameLocator('iframe[title="Предпросмотр портрета"]')
  const primary = frame.locator('.specialist-primary')
  const role = admin.getByRole('combobox',{name:'Предпросмотр'})
  const slider = admin.getByRole('slider')
  const reset = button('Сбросить к автоматическому')
  await open()
  assert.equal(await admin.getByText('Ширина в высотах головы').count(),0)
  await primary.waitFor({state:'attached'})
  assert.equal(await frame.locator('.specialist-secondary').count(),0)
  assert.equal(await role.locator('option[value=secondary]').count(),0)
  const before = await geometry(primary)
  await canvas.scrollIntoViewIfNeeded()
  const box = await canvas.boundingBox()
  assert.ok(box.height>60 && box.width<=390)
  const x = box.x+box.width*.55, y = box.y+box.height*.45
  await admin.mouse.move(x,y)
  await admin.mouse.down()
  await admin.mouse.move(x+18,y+9,{steps:4})
  await admin.mouse.up()
  const moved = await geometry(primary)
  assert.ok(Math.abs((moved[0]-before[0])*box.width/390-18)<1,JSON.stringify({before,moved,box}))
  await slider.press('PageUp')
  const main = await geometry(primary)
  assert.ok(main[2]>moved[2])
  await button('Компьютер').click()
  await role.selectOption('secondary')
  assert.equal(await slider.inputValue(),'100')
  await slider.press('ArrowLeft')
  const secondary = await geometry(frame.locator('.specialist-secondary'))
  await button('Телефон').click()
  assert.equal(await role.inputValue(),'primary')
  await role.selectOption('catalogue')
  await frame.locator('.specialist-showcase .specialist-primary').waitFor()
  const old = await geometry(primary)
  await canvas.scrollIntoViewIfNeeded()
  const phone = await canvas.boundingBox()
  const touch = await admin.context().newCDPSession(admin)
  const point = {x:phone.x+phone.width*.6,y:phone.y+phone.height*.68}
  await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point]})
  await touch.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:point.x-20,y:point.y-25}]})
  await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
  const mobile = await geometry(primary)
  assert.ok(mobile[0]<old[0] && mobile[1]<old[1],JSON.stringify({old,mobile}))
  assert.ok(await admin.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  const read = async()=> (await fetch(origin+'/api/v1/specialists/'+first.id)).json()
  assert.deepEqual((await read()).portraitPlacements,{})
  await button('Сохранить').click()
  await admin.getByText('Карточка сохранена.').waitFor()
  const saved = (await read()).portraitPlacements
  assert.deepEqual(Object.keys(saved).sort(),['catalogue','primary','secondary'])
  await site.goto(origin+'/')
  const home = site.locator('#specialists')
  await home.scrollIntoViewIfNeeded()
  assert.deepEqual(await geometry(home.locator('.specialist-primary')),main)
  assert.equal(await home.locator('.specialist-secondary').count(),0)
  await site.setViewportSize({width:1440,height:900})
  await home.locator('.specialist-secondary').waitFor()
  await home.getByRole('button',{name:'Предыдущий специалист'}).click()
  await site.locator('#specialists .specialist-secondary:not(.portrait-exit)[src*="'+first.id+'"]').waitFor()
  assert.deepEqual(await geometry(home.locator('.specialist-secondary:not(.portrait-exit)')),secondary)
  await site.setViewportSize({width:390,height:844})
  await site.goto(origin+'/specialists')
  assert.deepEqual(await geometry(site.locator('.specialist-showcase .specialist-primary').first()),mobile)
  await site.setViewportSize({width:1440,height:900})
  await button('Компьютер').click()
  await frame.locator('.specialist-showcase .specialist-primary').waitFor()
  const desktop = await geometry(primary)
  assert.equal(desktop[4],1440)
  assert.deepEqual(await geometry(site.locator('.specialist-showcase .specialist-primary')),desktop)
  assert.ok(await reset.isEnabled())
  assert.ok(await button('Сохранить').isDisabled())
  await button('Телефон').click()
  await frame.locator('.specialist-showcase .specialist-primary').waitFor()
  assert.deepEqual(await geometry(primary),mobile)
  assert.ok(await button('Сохранить').isDisabled())
  await open()
  assert.deepEqual(await geometry(primary),main)
  await reset.click()
  assert.deepEqual(await geometry(primary),before)
  await button('Сохранить').click()
  await admin.getByText('Карточка сохранена.').waitFor()
  delete saved.primary
  assert.deepEqual((await read()).portraitPlacements,saved)
  assert.deepEqual(errors,[])
})
