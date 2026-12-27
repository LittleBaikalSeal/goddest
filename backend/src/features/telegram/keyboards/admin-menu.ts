import { InlineKeyboard } from 'grammy'

export function adminMenu(url: string | undefined, owner: boolean) {
  const menu = new InlineKeyboard()
  if (url) menu.webApp('🚀 Открыть панель управления', url)
  if (owner) menu.row().text('👥 Администраторы', 'staff')
  return menu
}
