import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import type { AddressInfo } from 'node:net'
import test from 'node:test'
import express from 'express'
import { createBookingRouter, createBookingSender } from '../src/features/booking/router.js'

const body = () => ({ requestId: randomUUID(), name: 'Тест формы', phone: '+7 (999) 123-45-67', comment: '<Тест> & проверка', consent: true, privacy: true })
async function withRouter(notify: (message: string) => Promise<void>, run: (post: (body: unknown, headers?: Record<string, string>) => Promise<Response>) => Promise<void>) {
  const app = express(); app.use('/api/booking', createBookingRouter(notify, ['https://clinic.example']))
  const server = app.listen(0, '127.0.0.1'); await once(server, 'listening')
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/booking`
  try { await run((payload, headers) => fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(payload) })) }
  finally { await new Promise<void>(resolve => server.close(() => resolve())) }
}

test('booking validates fields and consent, deduplicates concurrent retries and limits repeat phones', async () => {
  const messages: string[] = []
  await withRouter(async message => { messages.push(message) }, async post => {
    for (const patch of [{ name: ' ' }, { name: 'x\ny' }, { phone: '123' }, { consent: false }, { privacy: false }, { comment: 'x'.repeat(2001) }, { requestId: '../x' }]) {
      assert.equal((await post({ ...body(), ...patch })).status, 422)
    }
    assert.equal((await post(body(), { Origin: 'https://other.example' })).status, 403)
    assert.equal(messages.length, 0)
    const valid = body()
    const responses = await Promise.all([post(valid, { Origin: 'https://clinic.example' }), post(valid), post(valid)])
    assert.deepEqual(responses.map(response => response.status), [200, 200, 200])
    for (const response of responses) assert.deepEqual(await response.json(), { ok: true })
    assert.equal(messages.length, 1)
    assert.match(messages[0], /\+79991234567/)
    assert.match(messages[0], /<Тест> & проверка/)
    assert.equal((await post({ ...valid, comment: 'changed' })).status, 409)
    assert.equal((await post(body())).status, 429)
  })
})

test('booking reports failed delivery and permits retry with the same id', async () => {
  let attempts = 0
  await withRouter(async () => { if (++attempts === 1) throw new Error('Telegram offline') }, async post => {
    const valid = body()
    const failed = await post(valid)
    assert.equal(failed.status, 503)
    assert.equal(typeof (await failed.json()).error.message, 'string')
    assert.equal((await post(valid)).status, 200)
    assert.equal(attempts, 2)
  })
})

test('Telegram delivery attempts all configured administrators; no success when every send fails', async () => {
  const ids = new Set([123, 456]), called: number[] = []
  const config = { mode: 'telegram' as const, botToken: 'test', adminIds: ids }
  const sender = createBookingSender(config, { sendMessage: async (id: number | string) => {
    called.push(Number(id)); if (Number(id) === 123) throw new Error('Blocked')
    return {} as never
  } })
  await sender('Test')
  assert.deepEqual(called, [...ids])
  await assert.rejects(createBookingSender(config, { sendMessage: async () => { throw new Error('Offline') } })('Test'))
  await assert.rejects(createBookingSender({ mode: 'development' })('Test'))
})
