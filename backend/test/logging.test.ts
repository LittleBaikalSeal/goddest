import { test } from 'node:test'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import assert from 'node:assert/strict'
import { createLog } from '../src/logger.js'
import { failureCode } from '../src/features/media/failure.js'
import { MediaError } from '../src/features/media/files.js'

test('Pino drops unknown fields, raw exceptions, secrets and unsafe field values', () => {
  let output=''
  const emit = createLog({write:line=>{output+=line}},'debug')
  const secret = 'privateMarker'
  for (const level of ['debug','info','warn','error','fatal'] as const) {
    emit(level,'http.request',{authorization:secret,Authorization:secret,Cookie:secret,body:secret,
      initData:secret,req:{headers:{cookie:secret}},error:new Error(secret),token:secret,previewAccess:secret,
      code:secret,method:secret,requestId:secret,assetId:secret,route:'/api/admin?previewAccess='+secret,status:503})
  }
  assert(!output.includes(secret))
  assert.deepEqual(output.trim().split('\n').map(line=>JSON.parse(line).level),[20,30,40,50,60])
  createLog({write:()=>assert.fail()},'warn')('info','http.request')
})

test('real Express, dependency failures and Telegram reconnection do not leak personal data', async () => {
  const {stdout,stderr} = await promisify(execFile)(process.execPath,['--import','tsx','test/fixtures/observability.mjs'],{
    env:{...process.env,LOG_LEVEL:'info',SLOW_OPERATION_MS:'1',DEBUG:'',TELEGRAM_PROXY_URL:''},
  })
  assert.equal(stderr,'')
  assert(!/privateMarker|example\.invalid|previewAccess|Cookie|auth_date|\bSELECT\b|\bUPDATE\b/i.test(stdout))
  const rows = stdout.trim().split('\n').map(line=>JSON.parse(line))
  const filter = (name:string) => rows.filter(row=>row.event===name)
  assert.equal(filter('auth.started').length,1)
  assert.equal(filter('auth.started')[0].requestId,rows.find(row=>row.first).first)
  for (const name of ['auth.denied','auth.expired','auth.failed','telegram.delivery_failed','telegram.lost','telegram.restored']) {
    assert.equal(filter(name).length,1,name)
  }
  for (const name of ['dependency.lost','dependency.restored']) assert.equal(filter(name).length,2)
  assert(filter('dependency.slow').some(row=>row.operation==='read'))
  assert.deepEqual(filter('http.request').map(row=>row.status),[200,200,401,401,400,404,404,503,500])
  assert.deepEqual(filter('http.rate_limited').map(row=>[row.status,row.code,row.route]),[[429,'BUSY','/api/v1/limit']])
  assert.equal(filter('http.request').at(-1).code,'INTERNAL')
  assert.deepEqual(filter('http.request').map(row=>[row.method,row.route]),[
    ...Array(4).fill(['GET','/api/admin/session']),
    ['POST','/api/admin/v1/reviews'],['GET','/api/admin/v1/branches/:key'],['GET','/api'],
    ['GET','/api/admin/session'],['GET','/api/v1/broken'],
  ])
  assert(filter('http.request').some(row=>row.route==='/api/admin/v1/branches/:key'))
  assert(filter('http.request').every(row=>row.durationMs>=0 && row.requestId))
})

test('video failures have safe categories',()=>{
  assert.equal(failureCode(new MediaError(415,'INVALID_MEDIA','fixture'),'UNKNOWN'),'FORMAT')
  assert.equal(failureCode({code:'ENOSPC'},'STORAGE'),'DISK_FULL')
  assert.equal(failureCode({killed:true},'FFMPEG'),'TIMEOUT')
  assert.equal(failureCode({code:1},'FFMPEG'),'FFMPEG')
  assert.equal(failureCode(new Error(),'STORAGE'),'STORAGE')
})
