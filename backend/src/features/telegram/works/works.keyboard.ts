import { InlineKeyboard } from 'grammy'

export function worksCategoryKeyboard(categories: { id: string; title: string }[]) {
  const keyboard = new InlineKeyboard()
  for (const category of categories) keyboard.text(category.title, 'category:' + category.id).row()
  return keyboard.text('❌ Отмена', 'works:cancel')
}
