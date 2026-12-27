import 'dotenv/config'
import { config as loadEnv } from 'dotenv'
import { prepareTemp } from './features/media/files.js'
import { processVideo } from './features/media/video.js'
import { Client } from 'minio'
import { once } from 'node:events'
import { createApp } from './app.js'
import { runtimeConfig, secret } from './config.js'
import { createPool } from './db/pool.js'
import { readAdminConfig } from './features/admin/config.js'
import { collectMedia, collectOrphans } from './features/media/cleanup.js'
import { startReviewImports } from './features/reviews/importer.js'
import { createBot } from './features/telegram/bot.js'
import { logger } from './logger.js'
import { createReadiness } from './readiness.js'

const { NODE_ENV, PGHOST, DATABASE_URL, DATABASE_URL_FILE, MINIO_ENDPOINT } = process.env
// The sample .env contains empty credentials and the container's internal MinIO port.
const local = NODE_ENV !== 'production' && !PGHOST && !DATABASE_URL && !DATABASE_URL_FILE && !MINIO_ENDPOINT
  ? loadEnv({ path: '.env.local', quiet: true, processEnv: {} }).parsed : undefined
const { host, port, infrastructure } = runtimeConfig({ ...process.env, ...local })
const config = readAdminConfig({ ...process.env, BOT_TOKEN: secret(process.env, 'BOT_TOKEN') })
const staging = process.env.DEPLOYMENT === 'staging'
if (staging && (NODE_ENV !== 'production' || config.mode !== 'telegram' || !config.miniAppUrl || !infrastructure)) {
  throw new Error('Staging requires production, Telegram, HTTPS and storage')
}
const pool = infrastructure ? createPool(infrastructure.database) : null
const storage = infrastructure ? new Client(infrastructure.storage) : null
const readiness = pool && infrastructure ? createReadiness(pool, infrastructure.storage) : null
const media = pool && storage && infrastructure
  ? { pool, storage, bucket: infrastructure.storage.bucket, tmpDir: infrastructure.media.tmpDir, onVideoQueued: nextVideo } : undefined
if (media) await prepareTemp(media.tmpDir)
const bot = !staging && config.mode === 'telegram' && pool ? createBot(config, pool) : undefined
let stopping = false
const app = createApp(config, undefined, async () =>
  !stopping && readiness !== null && readiness.check(), media)

let cleaning: Promise<void> | undefined
function cleanup() {
  cleaning ??= Promise.allSettled([
    media && collectMedia(media.pool, media.storage, media.bucket).then(() => collectOrphans(media)),
  ]).then(results => {
    if (results.some(result => result.status === 'rejected')) logger.error('Ошибка очистки временных медиа')
  }).finally(() => { cleaning = undefined })
}
let interval: NodeJS.Timeout | undefined
if (staging || infrastructure?.media.pauseCleanup) {
  logger.warn('Автоочистка медиа приостановлена')
} else if (media) {
  cleanup()
  interval = setInterval(cleanup, 3_600_000).unref()
}
const controller = new AbortController()
let processing: Promise<void> | undefined
let videoRequested = false
function nextVideo() {
  if (stopping || !media) return
  videoRequested = true
  if (processing) return
  // Drain the queue serially, including uploads committed while FFmpeg is busy.
  processing = (async () => {
    do {
      videoRequested = false
      const processed = await processVideo(media, controller.signal)
      if (!processed && !videoRequested) break
    } while (!stopping)
  })().catch(() => logger.error('Не удалось проверить очередь видео'))
    .finally(() => { processing = undefined })
}
nextVideo()
const videos = setInterval(nextVideo, 15_000).unref()
const server = app.listen(port, config.mode === 'telegram' ? host : '127.0.0.1')
server.requestTimeout = 15 * 60 * 1000
await once(server, 'listening')
logger.info({ port, mode: config.mode }, 'Express запущен')
if (!pool) logger.warn('Инфраструктура не настроена, /ready вернёт 503')
if (config.mode === 'telegram' && !config.miniAppUrl) logger.warn('Не задан MINI_APP_URL')

const stopImports = pool && !staging ? startReviewImports(pool) : () => {}

async function shutdown() {
  if (stopping) return
  stopping = true
  clearInterval(interval)
  clearInterval(videos)
  controller.abort()
  const deadline = setTimeout(() => {
    logger.error('Истекло время завершения процесса')
    process.exit(1)
  }, 30_000).unref()
  try {
    const drained = new Promise<void>(resolve => server.close(() => resolve()))
    await Promise.all([drained, bot?.isRunning() ? bot.stop() : undefined, cleaning, processing, stopImports()])
    readiness?.close()
    await pool?.end()
    logger.info('Процесс остановлен')
  } catch {
    logger.error('Ошибка завершения процесса')
    process.exitCode = 1
  } finally {
    clearTimeout(deadline)
  }
}
process.once('SIGTERM', shutdown)
process.once('SIGINT', shutdown)
void bot?.start({ onStart: () => { logger.info('Telegram polling запущен') } }).catch(() => {
  if (!stopping) {
    logger.error('Ошибка запуска Telegram-бота')
    process.exitCode = 1
    void shutdown()
  }
})
