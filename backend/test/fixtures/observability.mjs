// A child process exercises the production log sink without patching stdout or contacting third parties.
import { once } from 'node:events'
import { createHmac } from 'node:crypto'
import express from 'express'
import { httpLog, lastError } from '../../src/http-log.ts'
import { Bot } from 'grammy'
import { createApp } from '../../src/app.ts'
import { observeTelegram } from '../../src/features/telegram/bot.ts'
import { observePg, observedStorage } from '../../src/dependencies.ts'
import assert from 'node:assert/strict'
import { setTimeout as pause } from 'node:timers/promises'

const marker = 'privateMarker'
const failure = new Error('https://example.invalid/?access='+marker)
const bot = new Bot('999:fixture')
let online = false
bot.api.config.use(async () => {
  if (!online) throw failure
  return {ok:true,result:[]}
})
observeTelegram(bot)
for (let i=0;i<5;i++) await assert.rejects(bot.api.getUpdates())
await assert.rejects(bot.api.sendMessage(1,marker))
online = true
await bot.api.getUpdates()

const broken = async () => { throw Object.assign(failure,{code:'ECONNREFUSED'}) }
const query = observePg(broken)
await assert.rejects(query('UPDATE '+marker,[marker]))
await assert.rejects(observePg(broken,'connect')())
await observePg(()=>pause(8))('SELECT '+marker,[marker])
const storage = observedStorage({getObject:broken,putObject:broken,bucketExists:async()=>true})
await assert.rejects(storage.getObject(marker,marker))
await assert.rejects(storage.putObject(marker,marker,marker))
await storage.bucketExists(marker)
let db = true
const media = {pool:{query: async () => {
  if (!db) throw failure
  return {rows:[{active:false,stale:false}]}
}}}
const app = createApp({mode:'telegram',botToken:marker,ownerIds:new Set([1])},undefined,undefined,media)
const server = app.listen(0,'127.0.0.1')
await once(server,'listening')
const origin = 'http://127.0.0.1:'+server.address().port
function signed(age=0) {
  const auth_date = String(Math.floor(Date.now()/1000)-age)
  const user = JSON.stringify({id:1,username:marker})
  const key = createHmac('sha256','WebAppData').update(marker).digest()
  const hash = createHmac('sha256',key).update('auth_date='+auth_date+'\nuser='+user).digest('hex')
  return 'tma '+new URLSearchParams({auth_date,user,hash})
}
const authorization = signed()
try {
  const requests = new Set()
  async function send(path, status, header=authorization,body) {
    const response = await fetch(origin+path+'?previewAccess='+marker+'&token='+marker,{
      headers:{authorization:header,cookie:'sid='+marker,'content-type':'application/json','x-request-id':marker},
      method:body?'POST':'GET',body,
    })
    assert.equal(response.status,status)
    const id = response.headers.get('x-request-id')
    assert.match(id,/^[a-f0-9-]{36}$/)
    assert(!requests.has(id))
    requests.add(id)
    const result = await response.json()
    if (result.error?.requestId || status===503 && path.startsWith('/api/admin/')) assert.equal(result.error.requestId,id)
    return id
  }
  await send('/health',200)
  await send('/ready',503)
  const session = '/api/admin/session'
  const first = await send(session,200)
  await send(session,200)
  await send(session,401,marker)
  await send(session,401,signed(3800))
  await send('/api/admin/v1/reviews',400,authorization,'{"text":"'+marker)
  await send('/api/admin/v1/branches/'+marker,404)
  await send('/api/'+marker,404)
  db=false
  await send(session,503)
  console.log(JSON.stringify({first}))
} finally { server.close() }

const errors = express()
errors.use(httpLog())
const router = express.Router()
router.post('/limit', (_req,res)=>res.status(429).json({error:{code:'BUSY',message:marker}}))
router.get('/broken', ()=>{throw failure})
router.get('/media/:id', (_req,res)=>res.status(206).end())
errors.use('/api/v1',router)
errors.use(lastError)
const errorServer = errors.listen(0,'127.0.0.1')
await once(errorServer,'listening')
try {
  const base = 'http://127.0.0.1:'+errorServer.address().port+'/api/v1'
  assert.equal((await fetch(base+'/limit',{method:'POST',body:marker})).status,429)
  const broken = await fetch(base+'/broken')
  assert.equal(broken.status,500)
  assert(!(await broken.text()).includes(marker))
  assert.equal((await fetch(base+'/media/'+marker)).status,206)
} finally { errorServer.close() }
