import { randomUUID } from 'node:crypto'
import { Composer } from 'grammy'
import { defaultTransform } from '../../../../../shared/work-frame.mjs'
import { transaction } from '../../../db/pool.js'
import type { Media } from '../../media/files.js'
import { uploadTelegramPhoto } from '../../services/telegram-file.service.js'
import { fields, saveWork } from '../../works/store.js'
import { worksCategoryKeyboard } from './works.keyboard.js'

type Draft = { categoryId: string; before?: string }

export function worksHandlers(token: string, media?: Media) {
  const handlers = new Composer()
  const drafts = new Map<number, Draft>()

  handlers.callbackQuery('works:add', async ctx => {
    await ctx.answerCallbackQuery()
    if (!media) return ctx.reply('Хранилище недоступно.')
    const { rows } = await media.pool.query(
      "SELECT id,title FROM service_categories WHERE status='published' ORDER BY position,title,id")
    if (!rows.length) return ctx.reply('В каталоге пока нет опубликованных категорий.')
    await ctx.reply('📸 Новая работа\n\nВыберите категорию:', { reply_markup: worksCategoryKeyboard(rows) })
  })

  handlers.callbackQuery(/^category:([a-f0-9-]{36})$/, async ctx => {
    await ctx.answerCallbackQuery()
    if (!media) return ctx.reply('Хранилище недоступно.')
    const { rows: [category] } = await media.pool.query(
      "SELECT id,title FROM service_categories WHERE id::text=$1 AND status='published'", [ctx.match[1]])
    if (!category) return ctx.reply('Категория недоступна. Начните заново.')
    drafts.set(ctx.from.id, { categoryId: category.id })
    await ctx.reply(`Категория: ${category.title}\n\n📷 Отправьте фотографию ДО. Фото или файл JPG, PNG, WebP до 15 МБ.`)
  })

  handlers.on(['message:photo', 'message:document'], async ctx => {
    const draft = drafts.get(ctx.from.id)
    if (!draft || !media) return
    const doc = ctx.message.document
    const fileId = ctx.message.photo?.at(-1)?.file_id ??
      (doc && ['image/jpeg', 'image/png', 'image/webp'].includes(doc.mime_type ?? '') ? doc.file_id : undefined)
    if (!fileId) return ctx.reply('Отправьте фото или файл JPG, PNG, WebP.')
    const actor = { actor: 'bot' as const, telegramId: String(ctx.from.id), requestId: randomUUID() }
    const before = draft.before
    try {
      const assetId = await uploadTelegramPhoto(media, ctx.api, token, fileId, actor)
      if (drafts.get(ctx.from.id) !== draft) return
      if (!before) draft.before = assetId
      else {
        const data = fields.parse({
          title: 'Работа из Telegram', categoryId: draft.categoryId,
          before: { assetId: before, transform: defaultTransform },
          after: { assetId, transform: defaultTransform },
        })
        await transaction(media.pool, db => saveWork(db, randomUUID(), data, actor))
        drafts.delete(ctx.from.id)
      }
    } catch {
      return ctx.reply('Не удалось сохранить фотографию. Проверьте формат и размер файла (до 15 МБ) и попробуйте снова.')
    }
    await ctx.reply(before
      ? '✅ Черновик сохранён. Откройте «Работы» в админ-панели, выберите услугу и проверьте кадрирование.'
      : '✅ Фотография ДО сохранена!\n\nТеперь отправьте фотографию ПОСЛЕ.')
  })

  handlers.callbackQuery('works:cancel', async ctx => {
    await ctx.answerCallbackQuery()
    drafts.delete(ctx.from.id)
    await ctx.reply('Создание работы отменено.')
  })
  handlers.callbackQuery(['works:drafts', 'works:published'], async ctx => {
    await ctx.answerCallbackQuery()
    await ctx.reply('Черновики и опубликованные работы доступны в разделе «Работы» админ-панели.')
  })
  return handlers
}
