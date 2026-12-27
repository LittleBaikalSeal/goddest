import assert from 'node:assert/strict'
import { once } from 'node:events'
import { createServer } from 'node:net'
import test from 'node:test'
import { Api } from 'grammy'
import { telegramClient } from '../src/features/telegram/proxy.js'

test('Telegram client uses only explicit SOCKS5h, never falls back to another scheme', () => {
  assert.deepEqual(telegramClient(''),{})
  for (const url of ['socks5://host:1080','https://host:1080','socks5h://host','socks5h://user@host:1080']) {
    assert.throws(() => telegramClient(url))
  }
})

test('grammY passes a domain CONNECT on all methods and starts TLS before sending API data', async t => {
  let count = 0
  const server = createServer(socket => {
    socket.once('data', greeting => {
      assert.deepEqual([...greeting],[5,1,0])
      socket.write(Buffer.from([5]))
      setImmediate(()=>socket.write(Buffer.from([0])))
      socket.once('data', request => {
        assert.deepEqual([...request.subarray(0,5)],[5,1,0,3,16])
        assert.equal(request.subarray(5,21).toString(),'api.telegram.org')
        assert.equal(request.readUInt16BE(21),443)
        socket.write(Buffer.from([5,0,0,1,0,0,0,0,0,0]))
        socket.once('data', hello => {
          assert.equal(hello[0],22)
          assert.ok(hello.includes('api.telegram.org'))
          assert.ok(!hello.includes('fixture'))
          count++
          socket.end()
        })
      })
    })
  }).listen(0,'127.0.0.1')
  t.after(()=>server.close())
  await once(server,'listening')
  const address = server.address()
  assert.ok(address && typeof address !== 'string')
  const api = new Api('fixture',telegramClient('socks5h://127.0.0.1:'+address.port))
  await assert.rejects(api.getUpdates())
  await assert.rejects(api.sendMessage(1,'fixture'))
  await assert.rejects(api.editMessageText(1,1,'fixture'))
  assert.equal(count,3)
})
