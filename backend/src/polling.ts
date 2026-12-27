import './process-errors.js'
import { setTimeout as delay } from 'node:timers/promises'
import { HttpError } from 'grammy'
import { writeFile } from 'node:fs/promises'
import { databaseConfig, secret } from './config.js'
import { createPool } from './db/pool.js'
import { schemaReady } from './db/schema.js'
import { readAdminConfig } from './features/admin/config.js'
import { createBot } from './features/telegram/bot.js'
import { log, version } from './logger.js'

async function run() {
  const config = readAdminConfig({ ...process.env, BOT_TOKEN: secret(process.env, 'BOT_TOKEN') })
  if (config.mode !== 'telegram' || !config.miniAppUrl || process.env.NODE_ENV !== 'production') {
    throw new Error('Production Telegram configuration required')
  }
  const pool = createPool(databaseConfig(process.env))
  const lock = await pool.connect()
  lock.on('error', () => { log('fatal','telegram.failed'); process.exit(1) })
  const { rows: [row] } = await lock.query('SELECT pg_try_advisory_lock(81020,12) AS acquired')
  if (!row.acquired || !await schemaReady(pool)) throw new Error('Unavailable')
  const bot = createBot(config, pool)
  const shutdown = new AbortController()
  const stop = () => {
    shutdown.abort()
    if (bot.isRunning()) void bot.stop().catch(() => process.exit(1))
    else { log('info','telegram.stopped'); process.exit(0) }
  }
  process.once('SIGINT', stop)
  process.once('SIGTERM', stop)
  // Retry only read operations. Replaying a send after losing its response can duplicate it.
  bot.api.config.use(async (prev, method, payload, signal) => {
    if (method !== 'getUpdates' && method !== 'getWebhookInfo') return prev(method,payload,signal)
    for (let wait = 1000; ; wait = Math.min(wait * 2, 30_000)) {
      try {
        const response = await prev(method,payload,signal)
        if (method === 'getUpdates' && response.ok) await writeFile('/tmp/polling', String(Date.now()))
        return response
      } catch (error) {
        if (!(error instanceof HttpError) || signal?.aborted || shutdown.signal.aborted) throw error
        await delay(wait, undefined, { signal: shutdown.signal })
      }
    }
  })
  if ((await bot.api.getWebhookInfo()).url) throw new Error('Webhook already active')
  await bot.start({
    timeout: 25, allowed_updates: ['message','callback_query'],
    onStart: () => { log('info','telegram.started',{version}) },
  })
  log('info','telegram.stopped')
  lock.release(true)
  await pool.end()
}

// Grammy errors may include a URL, update or payload.
run().catch(() => {
  log('error','telegram.failed')
  process.exit(1)
})
