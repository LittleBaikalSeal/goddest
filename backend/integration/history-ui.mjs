import test from 'node:test'
import assert from 'node:assert/strict'
import { randomInt } from 'node:crypto'
import { chromium } from 'playwright'
import { media, auth, origin } from './admin-http.mjs'
import { accessStore } from '../dist/features/admin/access.js'

test('owner history, filters, guide, Telegram BackButton and administrator menu',async t=>{
  const id=randomInt(100000,100000000)
  const store=accessStore(media.pool,new Set([1,2]))
  const invite=await store.invite(1)
  await store.claim(invite.token,{id,first_name:'София'})
  await store.decide(1,invite.id,true)
  const prefix='Массаж лица '+randomInt(10000,99999)
  await media.pool.query(`INSERT INTO admin_audit(actor,telegram_id,request_id,entity,entity_id,action,occurred_at,changes)
    SELECT 'telegram',$1,gen_random_uuid(),'price_items',gen_random_uuid(),'price_items.update',
      now()-n*interval '1 minute',jsonb_build_object('employee','София','history',jsonb_build_object('title',$2::text||' · '||n||CASE WHEN n=1 THEN repeat('я',1800) ELSE '' END,
      'details',jsonb_build_array(jsonb_build_object('label','Стоимость','before','1 500 ₽','after','1 650 ₽'))))
      FROM generate_series(1,35) n`,[id,prefix])
  const browser=await chromium.launch({executablePath:process.env.REVIEWS_CHROMIUM_PATH})
  t.after(()=>browser.close())
  for(const width of [320,390,768,1440]) {
    const page=await browser.newPage({viewport:{width,height:850},isMobile:width<600,hasTouch:width<600})
    const errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    page.setDefaultTimeout(6000)
    await page.route(/^https:/,route=>route.abort())
    await page.addInitScript(({data,dark})=>{
      window.Telegram={WebApp:{initData:data,colorScheme:dark?'dark':'light',ready(){},expand(){},onEvent(){},offEvent(){},
        BackButton:{show(){},hide(){},onClick(fn){window.testBack=fn},offClick(){delete window.testBack}}}}
    },{data:auth(1).slice(4),dark:width===320})
    const fit=async state=>{
      await page.evaluate(()=>document.fonts.ready)
      assert.deepEqual(await page.evaluate(()=>[document.documentElement,...document.querySelectorAll('summary,button,label,.admin-panel,.admin-guide,dd')]
        .filter(el=>el.clientWidth && el.scrollWidth>el.clientWidth+1).map(el=>el.tagName)),[],width+' '+state)
      if(process.env.HISTORY_SHOTS) await page.screenshot({path:process.env.HISTORY_SHOTS+'/'+width+'-'+state+'.png'})
    }
    const button=name=>page.getByRole('button',{name,exact:true})
    const cards=page.locator('.admin-panel section details')
    await page.goto(origin+'/admin/')
    await page.locator('#history').waitFor()
    await page.locator('#history').scrollIntoViewIfNeeded()
    await fit('menu')
    let resolveRequest
    const gate=new Promise(resolve=>{resolveRequest=resolve})
    await page.route(url=>url.pathname==='/api/admin/v1/history',async route=>{
      await gate
      await route.fulfill({status:503,json:{error:{code:'INTERNAL'}}})
    },{times:1})
    await page.locator('#history').click()
    await page.getByText('Загружаем историю…').waitFor()
    resolveRequest()
    await page.getByText('Не удалось загрузить историю.').waitFor()
    await fit('error')
    await button('Повторить').click()
    await cards.first().waitFor()
    assert.equal(await cards.count(),30)
    await page.getByText('Фильтры',{exact:true}).click()
    await page.getByRole('combobox',{name:'Раздел',exact:true}).selectOption({label:'Прайс'})
    await page.getByLabel('Поиск по названию').fill(prefix)
    await fit('filters')
    await button('Показать').click()
    await button('Показать ещё').waitFor()
    await button('Показать ещё').click()
    await cards.nth(34).waitFor()
    assert.equal(await cards.count(),35)
    await cards.first().locator('summary').click()
    await cards.first().getByText('Было').waitFor()
    await cards.first().getByText('Стало').waitFor()
    await page.evaluate(()=>window.scrollTo(0,0))
    await fit('change')
    const guide=page.locator('.admin-guide')
    await cards.first().getByText('Было').scrollIntoViewIfNeeded()
    await fit('detail')
    let releaseHelp
    const helpGate=new Promise(resolve=>{releaseHelp=resolve})
    await page.route('**/api/admin/v1/history/help',async route=>{
      await helpGate
      await route.fulfill({status:503,json:{}})
    },{times:1})
    await button('Инструкция · История действий').click()
    await guide.getByText('Загружаем инструкцию…').waitFor()
    await fit('guide-loading')
    await button('Оглавление').click()
    await guide.getByRole('searchbox').waitFor()
    await page.evaluate(()=>window.testBack())
    await guide.getByText('Загружаем инструкцию…').waitFor()
    releaseHelp()
    await guide.getByRole('alert').waitFor()
    const retry=guide.getByRole('alert').getByRole('button',{name:'Повторить'})
    assert(await retry.evaluate(el=>parseFloat(getComputedStyle(el).marginInlineStart)>0))
    await fit('guide-error')
    await button('Оглавление').click()
    await guide.getByRole('searchbox').fill('услуги')
    await guide.getByText('Услуги',{exact:true}).first().waitFor()
    await page.evaluate(()=>window.testBack())
    await guide.getByRole('alert').getByText('Повторить').click()
    await guide.getByText('Как найти действие сотрудника?').waitFor()
    assert(await guide.locator('details').first().evaluate(el=>el.open))
    await fit('guide')
    await button('Оглавление').click()
    await guide.getByRole('searchbox').fill('действие сотрудника')
    await guide.getByText('История действий',{exact:true}).first().click()
    await guide.getByText('Как найти действие сотрудника?').waitFor()
    await button('Закрыть инструкцию').click()
    assert.equal(await cards.count(),35)
    assert.equal(await cards.first().evaluate(el=>el.open),true)
    assert.equal(await page.getByLabel('Поиск по названию').inputValue(),prefix)
    await page.getByLabel('Поиск по названию').fill('совсемнетакойпроцедуры')
    await button('Показать').click()
    await page.getByText(/Ничего не найдено/).waitFor()
    await button('Сбросить').click()
    await cards.first().waitFor()
    assert.equal(await cards.count(),30)
    await page.evaluate(()=>window.testBack())
    await page.locator('#history').waitFor()
    assert.deepEqual(errors,[])
    await page.close()
    t.diagnostic('viewport '+width+' OK')
  }
  const admin=await browser.newPage()
  await admin.route(/^https:/,route=>route.abort())
  await admin.addInitScript(initData=>{
    window.Telegram={WebApp:{initData,ready(){},expand(){},onEvent(){},offEvent(){}}}
  },auth(id).slice(4))
  const privateRequests=[]
  admin.on('request',req=>{if(req.url().includes('/v1/history'))privateRequests.push(req.method())})
  await admin.goto(origin+'/admin/')
  await admin.locator('#index').click()
  assert.equal(await admin.locator('#history').count(),0)
  await admin.getByRole('searchbox').fill('действие сотрудника')
  await admin.getByText('Найдено · 0').waitFor({timeout:5000})
  assert.deepEqual(privateRequests,[])
})
