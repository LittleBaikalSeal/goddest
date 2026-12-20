import type { Media } from '../media/files.js'
import { Composer } from 'grammy'
import type { AdminConfig } from '../admin/config.js'
import { handleStart } from './handlers/start.js'
import { worksHandlers } from './works/works.handlers.js'

export function createDispatcher({ adminIds, miniAppUrl, botToken }: Extract<AdminConfig, { mode: 'telegram' }>, media?: Media) {
  const dispatcher = new Composer()

  dispatcher.command('id', async (ctx) => {
    if (ctx.chat?.type !== 'private' || !ctx.from) return
    await ctx.reply(`Ваш Telegram ID: ${ctx.from.id}`)
  })

  dispatcher.use(async (ctx, next) => {
    if (ctx.chat?.type !== 'private') return

    if (!ctx.from || !adminIds.has(ctx.from.id)) {
      if (ctx.callbackQuery) {
        await ctx.answerCallbackQuery({ text: 'Доступ запрещён.', show_alert: true })
      } else {
        await ctx.reply('Доступ запрещён.')
      }
      return
    }
    await next()
  })

  dispatcher.command('start', (ctx) => handleStart(ctx, miniAppUrl))

  dispatcher.command('help', async (ctx) => {
    await ctx.reply(
      'Доступные команды:\n' +
      '/start — главная страница\n' +
      '/help — помощь\n' +
      '/id — узнать Telegram ID'
    )
  })

  dispatcher.use(worksHandlers(botToken, media))
  return dispatcher
}
