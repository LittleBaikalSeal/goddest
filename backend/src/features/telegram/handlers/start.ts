import type { Context } from 'grammy'
import type { Role } from '../../admin/access.js'
import { adminMenu } from '../keyboards/admin-menu.js'

export function handleStart(ctx: Context, url: string | undefined, role: Role | null) {
  if (!role) return ctx.reply('У вас нет доступа к панели управления. Для получения доступа обратитесь к администратору клиники.')
  return ctx.reply('Добро пожаловать в панель управления клиникой „Богиня“.', {
    reply_markup: adminMenu(url, role === 'owner'),
  })
}
