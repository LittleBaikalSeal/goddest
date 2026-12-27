import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFile } from 'node:fs/promises'
import { randomInt } from 'node:crypto'
import { Bot } from 'grammy'
import { chromium } from 'playwright'
import { media, auth, origin } from './admin-http.mjs'
import { accessStore, roleFor } from '../dist/features/admin/access.js'
import { createDispatcher } from '../dist/features/telegram/dispatcher.js'
import { processVideo } from '../dist/features/media/video.js'

const { pool } = media
const ownerIds = new Set([1,2])
const store = accessStore(pool,ownerIds)
const user = () => ({ id: randomInt(100000,100000000), first_name: 'Fixture', is_bot: false })
const session = authorization => fetch(origin + '/api/admin/session', { headers: { authorization } })

test('claims, expiry, cancellation and competing decisions are transactional', async () => {
  const guest = user()
  assert.equal((await session(auth(guest.id))).status,403)
  assert.equal((await (await session(auth(1))).json()).role,'owner')
  assert.throws(() => store.invite(guest.id))
  await assert.rejects(store.list(guest.id,false))
  const a = await store.invite(1)
  const { rows:[row] } = await pool.query(`SELECT expires_at-created_at=interval '24 hours' AS ttl,
    octet_length(token_hash) AS bytes FROM admin_invitations WHERE id=$1`,[a.id])
  assert.deepEqual(row,{ttl:true,bytes:32})
  assert.equal(await store.claim(a.token,{...guest,id:2}),undefined)
  const claims = await Promise.all([store.claim(a.token,guest),store.claim(a.token,user())])
  assert.equal(claims.filter(Boolean).length,1)
  const recipient = Number(claims.find(Boolean).telegram_id)
  assert.equal(await store.claim(a.token,user()),undefined)
  assert.equal((await session(auth(recipient))).status,403)
  assert.throws(()=>store.decide(recipient,a.id,true))
  const decisions = await Promise.all([store.decide(1,a.id,true),store.decide(2,a.id,true)])
  assert.equal(decisions.filter(Boolean).length,1)
  assert.equal((await session(auth(recipient))).status,200)
  assert.equal(await accessStore(pool,new Set([1,2,recipient])).revoke(1,a.id),undefined)
  assert.throws(()=>store.revoke(recipient,a.id))
  const b = await store.invite(2)
  assert.equal(await store.claim(b.token,{...guest,id:recipient}),undefined)
  assert.equal(await store.cancel(1,b.id),true)
  assert.equal(await store.claim(b.token,user()),undefined)
  assert.equal(await store.decide(1,b.id,true),undefined)
  for (const pending of [false,true]) {
    const link = await store.invite(2)
    if (pending) await store.claim(link.token,user())
    await pool.query("UPDATE admin_invitations SET created_at=now()-interval '25 hours',expires_at=now()-interval '1 hour' WHERE id=$1",[link.id])
    assert.equal(await store.claim(link.token,user()),undefined)
    assert.equal(await store.decide(1,link.id,true),undefined)
  }
  const rejected = await store.invite(2)
  const other = user()
  await store.claim(rejected.token,other)
  await store.decide(1,rejected.id,false)
  assert.equal(await roleFor(pool,ownerIds,other.id),null)
  await store.revoke(1,a.id)
  const events = await pool.query("SELECT action,changes FROM admin_audit WHERE entity_id=$1",[a.id])
  assert.deepEqual(events.rows.map(r=>r.action).sort(),['approve','grant','invite','request','revoke'].map(s=>'access.'+s))
  assert(!JSON.stringify(events.rows).includes(a.token))
})

test('private bot, approval, live Mini App revocation and native playback grants', async t => {
  const bot = new Bot('1:fixture',{botInfo:{id:123,is_bot:true,username:'fixture_bot',first_name:'Fixture'}})
  const calls = []
  bot.api.config.use(async (_,method,payload)=>{
    calls.push({method,...payload})
    return {ok:true,result:{message_id:calls.length}}
  })
  bot.use(createDispatcher({mode:'telegram',ownerIds,miniAppUrl:'https://example.test/admin/'},pool))
  const send = async (id,text) => {
    const from = {...user(),id}
    const message = {from,chat:{id,type:'private'},date:1,message_id:1}
    const update = text.startsWith('/') ? {message:{...message,text,entities:[{type:'bot_command',offset:0,length:6}]}}
      : {callback_query:{id:'fixture',from,message,data:text}}
    await bot.handleUpdate({update_id:calls.length+1,...update})
  }
  const id = user().id
  await send(1,'add')
  const link = calls.at(-1).text.split('?start=')[1]
  assert.equal(link.length,43)
  await send(id,'/start '+link)
  assert.equal(calls.filter(c=>c.text?.startsWith('Запрос на')).length,2)
  const button = c=>c.reply_markup.inline_keyboard[0][0].callback_data
  const approval = button(calls.at(-1))
  assert.equal((await session(auth(id))).status,403)
  await send(2,approval)
  assert.equal(calls.filter(c=>c.method==='editMessageText').length,2)
  await send(id,'/start')
  assert.equal(calls.at(-1).reply_markup.inline_keyboard.length,1)
  await send(id,'staff')
  assert.equal(calls.at(-1).show_alert,true)
  const authorization = auth(id)
  assert.equal((await (await session(authorization)).json()).role,'admin')
  const browser = await chromium.launch({executablePath:process.env.REVIEWS_CHROMIUM_PATH})
  t.after(()=>browser.close())
  for(const uid of [1,id]){
    const page = await browser.newPage({viewport:{width:390,height:844}})
    await page.route(/^https:/,route=>route.abort())
    await page.addInitScript(initData=>{
      window.Telegram={WebApp:{initData,colorScheme:'light',ready(){},expand(){},onEvent(){},offEvent(){},
        BackButton:{show(){},hide(){},onClick(){},offClick(){}}}}
    },auth(uid).slice(4))
    await page.goto(origin+'/admin/')
    await page.locator('#contacts').waitFor({timeout:8000})
    if(uid===1) { await page.close(); continue }
    const api=origin+'/api/admin/v1/media'
    const uploaded = await fetch(api+'?purpose=video',{method:'POST',headers:{authorization},
      body:await readFile(new URL('../test/fixtures/review.mp4',import.meta.url))})
    assert.equal(uploaded.status,202)
    const {assetId}=await uploaded.json()
    await processVideo(media,new AbortController().signal)
    const grant=await fetch(api+'/'+assetId+'/access',{method:'POST',headers:{authorization}})
    assert.equal(grant.status,200)
    const {url}=await grant.json()
    assert.equal((await fetch(origin+url,{method:'HEAD'})).status,200)
    await send(1,'revoke:'+approval.split(':')[1])
    assert.equal((await session(authorization)).status,200)
    await send(1,button(calls.at(-1)))
    assert.equal((await session(authorization)).status,403)
    assert.equal((await fetch(origin+url,{method:'HEAD'})).status,403)
    await page.locator('#contacts').click()
    await page.getByText('Доступ закрыт',{exact:true}).waitFor({timeout:6000})
    const renewal=await store.invite(1)
    await store.claim(renewal.token,{...user(),id,username:'renamed'})
    await store.decide(2,renewal.id,true)
    assert.equal((await session(authorization)).status,403)
    assert.equal(await store.revoke(1,approval.split(':')[1]),undefined)
    assert.equal(await roleFor(pool,ownerIds,id),'admin')
    await store.revoke(1,renewal.id)
  }
})

test('owners fail closed on database failure, including private media', async () => {
  const database = media.pool
  media.pool = { query: async () => { throw new Error('test outage') } }
  try {
    assert.equal((await session(auth(1))).status,503)
    const result = await fetch(origin + '/api/admin/v1/media', { headers: { authorization:auth(2) } })
    assert.equal(result.status,503)
    assert.equal((await result.json()).error.code,'DEPENDENCY_UNAVAILABLE')
  } finally { media.pool = database }
})
