
import { InlineKeyboard } from 'grammy'

export function adminMenu(miniAppUrl?: string) {
  const menu = new InlineKeyboard()
  if (miniAppUrl) menu.webApp('Открыть админ-панель', miniAppUrl).row()

  return menu
    .text('➕ Добавить работу', 'works:add')
    .row()
    .text('📂 Черновики', 'works:drafts')
    .row()
    .text('✅ Опубликованные работы', 'works:published')
}
