import { Readable } from 'node:stream'
import type { Api } from 'grammy'
import { maxImageBytes } from '../media/images.js'
import type { Media } from '../media/files.js'
import { uploadStream, type Actor } from '../media/uploads.js'

export async function uploadTelegramPhoto(media: Media, api: Api, token: string, fileId: string, actor: Actor) {
  const file = await api.getFile(fileId)
  if (file.file_size && file.file_size > maxImageBytes) throw new Error('Файл больше 15 МБ')
  const path = file.file_path
  if (!path || !/^[a-zA-Z0-9_./-]+$/.test(path) || path.split('/').includes('..'))
    throw new Error('Некорректный путь Telegram-файла')
  const response = await fetch(`https://api.telegram.org/file/bot${token}/${path}`, {
    signal: AbortSignal.timeout(30_000),
  })
  if (!response.ok || !response.body) throw new Error('Не удалось скачать файл из Telegram')
  const stream = Readable.from(response.body)
  try {
    const result = await uploadStream(media, stream, actor, { purpose: 'work' }, response.headers.get('content-length') ?? undefined)
    return result.assetId
  } finally {
    stream.destroy()
  }
}
