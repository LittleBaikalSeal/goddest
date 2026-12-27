import { telegramClient } from './proxy.js'
import { Bot } from 'grammy'
import type { Pool } from 'pg'
import type { AdminConfig } from '../admin/config.js'
import { createDispatcher } from './dispatcher.js'
import { log, availability, warnOnce } from '../../logger.js'

export function createBot(config: Extract<AdminConfig, { mode: 'telegram' }>, pool: Pool) {
  const bot = new Bot(config.botToken, { client: telegramClient() })
  observeTelegram(bot)
  bot.use(createDispatcher(config, pool))
  bot.catch(() => log('error','telegram.command_failed'))
  return bot
}

export function observeTelegram(bot: Bot) {
  const connection = availability('telegram')
  bot.api.config.use(async (prev,method,payload,signal) => {
    const polling = method === 'getUpdates' || method === 'getWebhookInfo'
    try {
      const response = await prev(method,payload,signal)
      if (polling) connection(response.ok)
      else if (!response.ok) warnOnce('telegram.delivery_failed')
      return response
    } catch (error) {
      if (!signal?.aborted) {
        if (polling) connection(false)
        else warnOnce('telegram.delivery_failed')
      }
      throw error
    }
  })
}
