import { spawn } from 'node:child_process'
import { once } from 'node:events'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { setTimeout as delay } from 'node:timers/promises'

assert.equal(process.env.TEST_ISOLATED, 'yes')
for (const unavailable of [false, true]) {
  test('startup, readiness and SIGTERM with ' + (unavailable ? 'missing' : 'working') + ' storage', { timeout: 20000 }, async t => {
    const env = {
      ...process.env, NODE_ENV: 'development', ADMIN_DEV_MODE: '1', PORT: '3030',
      STORAGE_DIR: '/tmp/test-files',
    }
    if (unavailable) env.MINIO_BUCKET = 'nonexistent-bucket'
    const child = spawn(process.execPath, ['dist/index.js'], { env, stdio: ['ignore', 'ignore', 'inherit'] })
    const exit = once(child, 'exit')
    t.after(() => { if (child.exitCode === null) child.kill('SIGKILL') })
    const base = 'http://127.0.0.1:3030'
    for (let i = 0; i < 80; i++) {
      if (await fetch(base + '/health').then(r => r.ok, () => false)) break
      await delay(100)
    }
    assert.equal((await fetch(base + '/ready')).status, unavailable ? 503 : 200)
    assert.equal((await fetch(base + '/health')).status, 200)
    assert.equal((await fetch(base + '/api/contacts')).status, 404)
    assert.equal((await fetch(base + '/api/v1/branches')).status, 200)
    assert.equal((await fetch(base + '/api/admin/session')).status, 401)
    child.kill('SIGTERM')
    assert.deepEqual(await exit, [0, null])
  })
}
