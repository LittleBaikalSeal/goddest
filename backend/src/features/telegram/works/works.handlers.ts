
import { randomUUID } from 'node:crypto'
import { mkdir, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { Composer } from 'grammy'

import {
  saveTelegramImage,
  type SavedImage,
} from '../../services/telegram-file.service.js'

import { worksCategoryKeyboard } from './works.keyboard.js'
import { worksRoot } from '../../works/storage-path.js'

// Категории процедур
type Category = 'lips' | 'nose' | 'chin' | 'oval'

// Состояние создания работы
type Draft = {
  id: string
  category: Category
  step: 'before' | 'after'
  directory: string
  before?: SavedImage
  after?: SavedImage
}

// Временные черновики пользователей
const drafts = new Map<number, Draft>()

// Названия категорий
const categoryNames: Record<Category, string> = {
  lips: 'Губы',
  nose: 'Нос',
  chin: 'Подбородок',
  oval: 'Овал лица',
}

export const worksHandlers = new Composer()

// ========================================
// 1. Начало создания работы
// ========================================

worksHandlers.callbackQuery('works:add', async (ctx) => {
  await ctx.answerCallbackQuery()

  await ctx.reply(
    '📸 Новая работа\n\n' +
    'Выберите область процедуры:',
    {
      reply_markup: worksCategoryKeyboard(),
    }
  )
})

// ========================================
// 2. Выбор категории
// ========================================

worksHandlers.callbackQuery(
  /^category:(lips|nose|chin|oval)$/,
  async (ctx) => {
    await ctx.answerCallbackQuery()

    const category = ctx.match[1] as Category
    const userId = ctx.from.id

    // Удаляем предыдущую незавершённую загрузку
    const previous = drafts.get(userId)

    if (previous) {
      await rm(previous.directory, {
        recursive: true,
        force: true,
      })

      drafts.delete(userId)
    }

    // Создаём уникальный ID работы
    const id = randomUUID()

    const directory = path.join(worksRoot, id)

    // Создаём черновик
    drafts.set(userId, {
      id,
      category,
      directory,
      step: 'before',
    })

    console.log('[WORKS] Создан черновик:', {
      id,
      category,
      userId,
    })

    await ctx.reply(
      `Категория: ${categoryNames[category]}\n\n` +
      '📷 Отправьте фотографию ДО.\n\n' +
      'Можно отправить обычное фото ' +
      'или изображение файлом.\n\n' +
      'Поддерживаемые форматы: JPG, PNG, WebP.\n' +
      'Максимальный размер: 15 МБ.'
    )
  }
)

// ========================================
// 3. Получение и сохранение фотографий
// ========================================

worksHandlers.on(
  ['message:photo', 'message:document'],
  async (ctx) => {
    const userId = ctx.from.id
    const draft = drafts.get(userId)

    // Если пользователь не создаёт работу,
    // сообщение не обрабатываем
    if (!draft) return

    console.log('[WORKS] Получено сообщение:', {
      userId,
      draftId: draft.id,
      step: draft.step,
      hasPhoto: Boolean(ctx.message.photo),
      hasDocument: Boolean(ctx.message.document),
    })

    let fileId: string | undefined

    // ------------------------------------
    // Обычная фотография Telegram
    // ------------------------------------

    if (ctx.message.photo?.length) {
      // Telegram может присылать несколько
      // размеров одной фотографии.
      // Выбираем последний — обычно крупнейший.
      const photo = ctx.message.photo.at(-1)!

      fileId = photo.file_id

      console.log('[WORKS] Получено обычное фото:', {
        width: photo.width,
        height: photo.height,
        size: photo.file_size,
        fileIdPresent: Boolean(fileId),
      })
    }

    // ------------------------------------
    // Изображение, отправленное файлом
    // ------------------------------------

    else if (ctx.message.document) {
      const document = ctx.message.document

      console.log('[WORKS] Получен документ:', {
        mimeType: document.mime_type,
        size: document.file_size,
        fileIdPresent: Boolean(document.file_id),
      })

      const supportedMimeTypes = [
        'image/jpeg',
        'image/png',
        'image/webp',
      ]

      if (
        supportedMimeTypes.includes(
          document.mime_type ?? ''
        )
      ) {
        fileId = document.file_id
      }
    }

    // ------------------------------------
    // Проверяем формат сообщения
    // ------------------------------------

    if (!fileId) {
      console.warn(
        '[WORKS] Не удалось определить file_id изображения'
      )

      await ctx.reply(
        '❌ Не удалось распознать изображение.\n\n' +
        'Отправьте фото или файл JPG, PNG, WebP.'
      )

      return
    }

    // ------------------------------------
    // Проверяем токен
    // ------------------------------------

    const token = process.env.BOT_TOKEN

    if (!token) {
      console.error('[WORKS] BOT_TOKEN отсутствует')

      await ctx.reply(
        'Ошибка конфигурации бота.'
      )

      return
    }

    const currentStep = draft.step

    // ------------------------------------
    // Скачиваем изображение
    // ------------------------------------

    try {
      console.log('[WORKS] Начинаем скачивание:', {
        draftId: draft.id,
        step: currentStep,
      })

      const image = await saveTelegramImage({
        api: ctx.api,
        token,
        fileId,
        directory: draft.directory,
        name: currentStep,
      })

      console.log('[WORKS] Изображение сохранено:', {
        draftId: draft.id,
        step: currentStep,
        filename: image.filename,
        size: image.size,
        format: image.format,
      })

      // ----------------------------------
      // Сохранили фотографию ДО
      // ----------------------------------

      if (currentStep === 'before') {
        draft.before = image
        draft.step = 'after'

        await ctx.reply(
          '✅ Фотография ДО сохранена!\n\n' +
          'Теперь отправьте фотографию ПОСЛЕ.'
        )

        return
      }

      // ----------------------------------
      // Сохранили фотографию ПОСЛЕ
      // ----------------------------------

      draft.after = image

      if (!draft.before) {
        throw new Error(
          'Фотография ДО отсутствует в черновике'
        )
      }

      // Создаём метаданные работы
      const metadata = {
        id: draft.id,
        category: draft.category,
        status: 'draft',
        adminTelegramId: userId,
        createdAt: new Date().toISOString(),
        images: {
          before: draft.before,
          after: draft.after,
        },
      }

      await mkdir(draft.directory, {
        recursive: true,
      })

      await writeFile(
        path.join(
          draft.directory,
          'metadata.json'
        ),
        JSON.stringify(metadata, null, 2),
        'utf8'
      )

      // Удаляем черновик из оперативной памяти.
      // Фотографии и metadata.json остаются на диске.
      drafts.delete(userId)

      console.log('[WORKS] Работа сохранена:', {
        id: draft.id,
        category: draft.category,
      })

      await ctx.reply(
        '✅ Работа успешно сохранена!\n\n' +
        `Область: ${categoryNames[draft.category]}\n` +
        `ID: ${draft.id}\n\n` +
        'Оригиналы ДО и ПОСЛЕ сохранены.\n\n' +
        'Откройте раздел «Работы» в админ-панели для ручного кадрирования.'
      )
    }

    // ------------------------------------
    // Обработка ошибок
    // ------------------------------------

    catch (error) {
      const errorMessage =
        error instanceof Error
          ? error.message
          : String(error)

      console.error('[WORKS] Ошибка загрузки:', {
        draftId: draft.id,
        step: currentStep,
        message: errorMessage,
      })

      await ctx.reply(
        '❌ Не удалось сохранить фотографию.\n\n' +
        'Проверьте формат и размер файла ' +
        '(до 15 МБ) и попробуйте снова.'
      )
    }
  }
)

// ========================================
// 4. Отмена создания работы
// ========================================

worksHandlers.callbackQuery(
  'works:cancel',
  async (ctx) => {
    await ctx.answerCallbackQuery()

    const userId = ctx.from.id
    const draft = drafts.get(userId)

    if (draft) {
      try {
        await rm(draft.directory, {
          recursive: true,
          force: true,
        })

        drafts.delete(userId)
      } catch (error) {
        console.error(
          '[WORKS] Ошибка удаления черновика:',
          error instanceof Error
            ? error.message
            : String(error)
        )

        await ctx.reply(
          'Не удалось удалить временные файлы. ' +
          'Попробуйте ещё раз.'
        )

        return
      }
    }

    await ctx.reply(
      '❌ Создание работы отменено.'
    )
  }
)

// ========================================
// 5. Черновики
// ========================================

worksHandlers.callbackQuery(
  'works:drafts',
  async (ctx) => {
    await ctx.answerCallbackQuery()

    await ctx.reply(
      '📂 Черновики доступны в разделе «Работы» админ-панели.'
    )
  }
)

// ========================================
// 6. Опубликованные работы
// ========================================

worksHandlers.callbackQuery(
  'works:published',
  async (ctx) => {
    await ctx.answerCallbackQuery()

    await ctx.reply(
      '✅ Опубликованные работы доступны в разделе «Работы» админ-панели.'
    )
  }
)
