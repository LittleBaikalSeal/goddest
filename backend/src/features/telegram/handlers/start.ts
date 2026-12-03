
import type { Context } from 'grammy'
import { adminMenu } from '../keyboards/admin-menu.js'

export async function handleStart(ctx: Context, miniAppUrl?: string) {
  await ctx.reply(
    '⚙️ Панель управления «Богиня»\n\n' +
    'Выберите действие:',
    {
      reply_markup: adminMenu(miniAppUrl),
    }
  )
}
