
import { InlineKeyboard } from 'grammy'

export function worksCategoryKeyboard() {
  return new InlineKeyboard()
    .text('💋 Губы', 'category:lips')
    .text('👃 Нос', 'category:nose')
    .row()
    .text('Подбородок', 'category:chin')
    .text('Овал лица', 'category:oval')
    .row()
    .text('❌ Отмена', 'works:cancel')
}
