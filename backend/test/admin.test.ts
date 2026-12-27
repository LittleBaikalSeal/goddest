import assert from 'node:assert/strict'
import { once } from 'node:events'
import { createHmac } from 'node:crypto'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { Bot } from 'grammy'
import type { Update } from 'grammy/types'
import { createApp } from '../src/app.js'
import { createAdminAuthorizer } from '../src/features/admin/auth.js'
import { readAdminConfig } from '../src/features/admin/config.js'
import { createDispatcher } from '../src/features/telegram/dispatcher.js'

const botToken = '123456:test-token'
const miniAppUrl = 'https://example.test/admin/'
const config = {
  mode: 'telegram',
  botToken,
  miniAppUrl,
  ownerIds: new Set([123456789, 987654321]),
} as const
const pool = { query: async () => ({ rows: [{ active: false, stale: false }] }) } as unknown as import('pg').Pool
const lookup = async (id: number) => config.ownerIds.has(id) ? 'owner' as const : null
const now = 1_800_000_000

function signedHeader(userId: number, authDate = now) {
  const user = JSON.stringify({ id: userId, first_name: 'Тест &= +', photo_url: 'https://t.me/i/userpic/test' })
  const signature = 'telegram-test-signature'
  const checkString = `auth_date=${authDate}\nquery_id=test-id\nsignature=${signature}\nuser=${user}`
  const key = createHmac('sha256', 'WebAppData').update(botToken).digest()
  const hash = createHmac('sha256', key).update(checkString).digest('hex')
  const data = new URLSearchParams({ user, query_id: 'test-id', auth_date: String(authDate), signature, hash })
  return `tma ${data}`
}

test('multiple authorized administrators and Telegram HMAC validation', async () => {
  const authorize = createAdminAuthorizer(config, lookup)
  for (const id of config.ownerIds) {
    assert.deepEqual(await authorize(signedHeader(id), now), { ok: true, mode: 'telegram', expiresIn: 3600, telegramId: id, role: 'owner' })
  }
  assert.deepEqual(await authorize(signedHeader(42), now), { ok: false, code: 'FORBIDDEN' })
  for (const header of [
    undefined,
    'Dev',
    signedHeader(123456789).replace('123456789', '987654321'),
    signedHeader(123456789) + '&auth_date=1',
    signedHeader(123456789).replace(/hash=.+/, 'hash=ff'),
  ]) {
    assert.deepEqual(await authorize(header, now), { ok: false, code: 'UNAUTHORIZED' })
  }
})

test('authorization expires after one hour and rejects future dates', async () => {
  const authorize = createAdminAuthorizer(config, lookup)
  assert.deepEqual(await authorize(signedHeader(123456789, now - 3599), now), {
    ok: true, mode: 'telegram', expiresIn: 1, telegramId: 123456789, role: 'owner',
  })
  assert.deepEqual(await authorize(signedHeader(123456789, now - 3600), now), { ok: false, code: 'EXPIRED' })
  assert.deepEqual(await authorize(signedHeader(123456789, now + 31), now), { ok: false, code: 'UNAUTHORIZED' })
})

test('configuration requires explicit owners and rejects legacy access', () => {
  assert.throws(() => readAdminConfig({ BOT_TOKEN: botToken, ADMIN_TELEGRAM_ID: '123456789' }))
  assert.throws(() => readAdminConfig({ BOT_TOKEN: botToken, OWNER_TELEGRAM_IDS: '1', ADMIN_TELEGRAM_IDS: '2' }))
  assert.deepEqual(readAdminConfig({
    BOT_TOKEN: botToken, OWNER_TELEGRAM_IDS: '123456789, 987654321', MINI_APP_URL: miniAppUrl,
  }), config)
  for (const url of ['https://example.test/', 'https://example.test/admin']) {
    assert.deepEqual(readAdminConfig({
      BOT_TOKEN: botToken, OWNER_TELEGRAM_IDS: '123456789, 987654321', MINI_APP_URL: url,
    }), config)
  }
  assert.throws(() => readAdminConfig({ BOT_TOKEN: botToken, OWNER_TELEGRAM_IDS: '42,0' }))
  assert.throws(() => readAdminConfig({
    BOT_TOKEN: botToken, OWNER_TELEGRAM_IDS: '42', MINI_APP_URL: 'http://example.test/admin/',
  }))
  assert.throws(() => readAdminConfig({ NODE_ENV: 'production', ADMIN_DEV_MODE: '1' }))
  assert.deepEqual(readAdminConfig({ NODE_ENV: 'development', ADMIN_DEV_MODE: '1' }), { mode: 'development' })
})

test('/start sends an inline Mini App button only to allowlisted users in private chats', async () => {
  const bot = new Bot(botToken, {
    botInfo: {
      id: 123456, is_bot: true, first_name: 'Test', username: 'test_bot',
      can_join_groups: true, can_read_all_group_messages: false, supports_inline_queries: false,
      can_connect_to_business: false, has_main_web_app: false, has_topics_enabled: false,
      allows_users_to_create_topics: false,
    },
  })
  const replies: unknown[] = []
  bot.api.config.use(async (previous, method, payload) => {
    assert.equal(method, 'sendMessage')
    replies.push(JSON.parse(JSON.stringify(payload)))
    return { ok: true, result: true } as Awaited<ReturnType<typeof previous>>
  })
  bot.use(createDispatcher(config, pool))

  function update(id: number, group = false): Update {
    return {
      update_id: id,
      message: {
        message_id: id, date: now, text: '/start',
        from: { id, is_bot: false, first_name: 'Тест' },
        chat: group ? { id: -10, type: 'group', title: 'Тест' } : { id, type: 'private', first_name: 'Тест' },
        entities: [{ type: 'bot_command', offset: 0, length: 6 }],
      },
    }
  }

  await bot.handleUpdate(update(42))
  await bot.handleUpdate(update(987654321, true))
  await bot.handleUpdate(update(987654321))
  assert.equal(replies.length, 2)
  assert.deepEqual(replies[0], { chat_id: 42, text: 'У вас нет доступа к панели управления. Для получения доступа обратитесь к администратору клиники.' })
  assert.doesNotMatch(JSON.stringify(replies[1]), /works:/)
  assert.match(JSON.stringify(replies[1]), /👥 Администраторы/)
  const menu = (replies[1] as { reply_markup: { inline_keyboard: unknown[][] } }).reply_markup.inline_keyboard
  assert.deepEqual(menu[0], [{ text: '🚀 Открыть панель управления', web_app: { url: miniAppUrl } }])
})

async function withApp(config: Parameters<typeof createApp>[0], run: (base: string) => Promise<void>, dist?: string) {
  const server = createApp(config, dist, undefined, {pool} as import('../src/features/media/files.js').Media).listen(0, '127.0.0.1')
  await once(server, 'listening')
  try {
    await run(`http://127.0.0.1:${(server.address() as AddressInfo).port}`)
  } finally {
    await new Promise<void>((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve())
    })
  }
}

test('Express protects the entire admin router and preserves public health', async () => {
  await withApp(config, async (base) => {
    const timestamp = Math.floor(Date.now() / 1000)
    const admin = { Authorization: signedHeader(123456789, timestamp) }
    const session = await fetch(base + '/api/admin/session', { headers: admin })
    assert.equal(session.status, 200)
    assert.equal(session.headers.get('cache-control'), 'no-store')
    const body = await session.json()
    assert.equal(body.mode, 'telegram')
    assert.ok(body.expiresIn >= 3590 && body.expiresIn <= 3600)
    for (const [path, header, status, code] of [
      ['session', '', 401, 'UNAUTHORIZED'],
      ['session', 'Dev', 401, 'UNAUTHORIZED'],
      ['session', signedHeader(42, timestamp), 403, 'FORBIDDEN'],
      ['session', signedHeader(123456789, timestamp - 3600), 401, 'EXPIRED'],
      ['unknown', '', 401, 'UNAUTHORIZED'],
      ['unknown', admin.Authorization, 404, 'NOT_FOUND'],
    ] as const) {
      const response = await fetch(base + '/api/admin/' + path, { headers: { Authorization: header } })
      assert.equal(response.status, status)
      assert.equal((await response.json()).error.code, code)
    }
    const anonymousPost = await fetch(base + '/api/admin/session', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{',
    })
    assert.equal(anonymousPost.status, 401)
    for (const section of ['contacts', 'works', 'v1/reviews', 'v1/reviews/sources', 'v1/reviews/config']) {
      const response = await fetch(base + '/api/admin/' + section)
      assert.equal(response.status, 401, section)
      assert.equal(response.headers.get('cache-control'), 'no-store')
      assert.equal((await response.json()).error.code, 'UNAUTHORIZED')
    }
    const health = await fetch(base + '/health')
    assert.deepEqual(await health.json(), { status: 'ok' })
    const readiness = await fetch(base + '/ready')
    assert.equal(readiness.status, 503)
    assert.equal(readiness.headers.get('cache-control'), 'no-store')
    assert.deepEqual(await readiness.json(), { status: 'unavailable' })
  })
})

test('production serves public pages, the Mini App and static assets independently', async t => {
  const dist = await mkdtemp(join(tmpdir(), 'goddess-dist-'))
  t.after(() => rm(dist, { recursive: true, force: true }))
  await mkdir(join(dist, 'admin'))
  await mkdir(join(dist, 'assets'))
  await writeFile(join(dist, 'index.html'), 'public')
  await writeFile(join(dist, 'admin/index.html'), 'mini-app')
  await writeFile(join(dist, 'assets/site.js'), 'script')

  await withApp(config, async base => {
    const pages = [
      '/', '/services', '/works', '/specialists', '/prices', '/promotions', '/about',
      '/reviews', '/contacts', '/articles', '/jobs', '/loyalty', '/legal',
      '/services/acne', '/services/online-integrative', '/promotions/protocol',
      '/articles/article-1', '/jobs/chief-doctor', '/loyalty/laser-lipolysis',
    ]
    for (const path of pages) {
      const response = await fetch(base + path)
      assert.equal(response.status, 200, path)
      assert.match(response.headers.get('content-type') ?? '', /^text\/html/)
      assert.equal(await response.text(), 'public', path)
      const head = await fetch(base + (path === '/' ? path : path + '/') + '?test=1', { method: 'HEAD' })
      assert.equal(head.status, 200, path)
      assert.equal(head.headers.get('content-length'), response.headers.get('content-length'))
      assert.equal(await head.text(), '')
    }
    const redirect = await fetch(base + '/admin', { redirect: 'manual' })
    assert.equal(redirect.status, 301)
    assert.equal(redirect.headers.get('location'), '/admin/')
    assert.equal(await (await fetch(base + '/admin/')).text(), 'mini-app')
    assert.equal(await (await fetch(base + '/assets/site.js')).text(), 'script')

    for (const path of ['/api', '/api/unknown', '/api/works/missing', '/api/reviews/absent', '/api/booking/missing']) {
      const response = await fetch(base + path)
      assert.equal(response.status, 404, path)
      assert.equal((await response.json()).error.code, 'NOT_FOUND')
    }
    for (const path of [
      '/missing', '/admin/missing', '/assets/missing.js', '/favicon.ico', '/services/file.webp',
      '/articles/a/b', '/jobs/invalid--slug', '/loyalty/-invalid', '/works/item', '/services//',
    ]) {
      assert.equal((await fetch(base + path)).status, 404, path)
    }
    assert.equal((await fetch(base + '/articles', { method: 'POST' })).status, 404)
    const booking = await fetch(base + '/api/booking', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}',
    })
    assert.equal(booking.status, 422)
    assert.equal(typeof (await booking.json()).error.message, 'string')
  }, dist)
})

test('public demo never mounts the Mini App, admin API or booking handler', async t => {
  const dist = await mkdtemp(join(tmpdir(), 'goddess-demo-'))
  t.after(() => rm(dist, { recursive: true, force: true }))
  await mkdir(join(dist, 'admin'))
  await writeFile(join(dist, 'index.html'), 'public')
  await writeFile(join(dist, 'admin/index.html'), 'private')
  await withApp({ mode: 'public' }, async base => {
    for (const path of ['/', '/services/acne', '/equipment/neodymium']) {
      assert.equal(await (await fetch(base + path)).text(), 'public')
    }
    for (const path of ['/admin/', '/admin/index.html', '/api/admin/session', '/api/admin/v1/reviews']) {
      assert.equal((await fetch(base + path, { headers: { Authorization: 'Dev' } })).status, 404, path)
    }
    assert.equal((await fetch(base + '/api/booking', { method: 'POST' })).status, 404)
  }, dist)
})

test('local development session requires the explicit dev header', async () => {
  await withApp({ mode: 'development' }, async (base) => {
    const url = base + '/api/admin/session'
    const allowed = await fetch(url, { headers: { Authorization: 'Dev' } })
    assert.deepEqual(await allowed.json(), { mode: 'development', expiresIn: null })
    const anonymous = await fetch(url)
    assert.equal(anonymous.status, 401)
  })
})
