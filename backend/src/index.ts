import 'dotenv/config'

import { createApp } from './app.js'
import { readAdminConfig } from './features/admin/config.js'
import { createBot } from './features/telegram/bot.js'

import { cleanupReviewMedia } from './features/reviews/media.js'

const cleanup = () => cleanupReviewMedia().catch(() => console.error('Не удалось очистить временные медиа отзывов.'))
const port = Number(process.env.PORT ?? 3001)
const config = readAdminConfig(process.env)
const app = createApp(config)
void cleanup()
setInterval(() => { void cleanup() }, 60 * 60 * 1000).unref()

if (config.mode === 'development') {
  const server = app.listen(port, '127.0.0.1', () => {
    console.log(`Express (локальный режим): http://127.0.0.1:${port}`)
  })
  server.requestTimeout = 15 * 60 * 1000
} else {
  if (!config.miniAppUrl) console.warn('Укажите MINI_APP_URL для кнопки открытия Mini App.')
  const bot = createBot(config)
  const server = app.listen(port, process.env.HOST || '0.0.0.0', () => {
    console.log(`Express: http://localhost:${port}`)
  })
  server.requestTimeout = 15 * 60 * 1000
  void bot.start({
    onStart: (me) => console.log(`Telegram polling запущен: @${me.username}`),
  }).catch((error: unknown) => {
    console.error('Ошибка запуска Telegram-бота:', error instanceof Error ? error.message : 'неизвестная ошибка')
    process.exit(1)
  })
}
