
import { Bot } from 'grammy'
import type { AdminConfig } from '../admin/config.js'
import { createDispatcher } from './dispatcher.js'

export function createBot(config: Extract<AdminConfig, { mode: 'telegram' }>) {
  const bot = new Bot(config.botToken)
  bot.use(createDispatcher(config))
  bot.catch((error) => {
    console.error('Ошибка Telegram-бота:', error.message)
  })
  return bot
}
