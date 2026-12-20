import type { Media } from '../media/files.js'

import { Bot } from 'grammy'
import type { AdminConfig } from '../admin/config.js'
import { createDispatcher } from './dispatcher.js'

export function createBot(config: Extract<AdminConfig, { mode: 'telegram' }>, media?: Media) {
  const bot = new Bot(config.botToken)
  bot.use(createDispatcher(config, media))
  bot.catch((error) => {
    console.error('Ошибка Telegram-бота:', error.message)
  })
  return bot
}
