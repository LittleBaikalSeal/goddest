import { telegramClient } from './proxy.js'
import { Bot } from 'grammy'
import type { Pool } from 'pg'
import type { AdminConfig } from '../admin/config.js'
import { createDispatcher } from './dispatcher.js'
import { logger } from '../../logger.js'

export function createBot(config: Extract<AdminConfig, { mode: 'telegram' }>, pool: Pool) {
  const bot = new Bot(config.botToken, { client: telegramClient() })
  bot.use(createDispatcher(config, pool))
  bot.catch(() => logger.error('Ошибка обработки команды Telegram'))
  return bot
}
