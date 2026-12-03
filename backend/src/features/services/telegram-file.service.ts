
import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import type { Api } from 'grammy'

const MAX_FILE_SIZE = 15 * 1024 * 1024

export type SavedImage = {
  filename: string
  size: number
  format: 'jpeg' | 'png' | 'webp'
}

function detectImage(buffer: Buffer): {
  format: SavedImage['format']
  extension: string
} {
  // JPEG
  if (
    buffer.length >= 3 &&
    buffer[0] === 0xff &&
    buffer[1] === 0xd8 &&
    buffer[2] === 0xff
  ) {
    return { format: 'jpeg', extension: 'jpg' }
  }

  // PNG
  if (
    buffer.length >= 8 &&
    buffer.subarray(0, 8).equals(
      Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])
    )
  ) {
    return { format: 'png', extension: 'png' }
  }

  // WebP
  if (
    buffer.length >= 12 &&
    buffer.toString('ascii', 0, 4) === 'RIFF' &&
    buffer.toString('ascii', 8, 12) === 'WEBP'
  ) {
    return { format: 'webp', extension: 'webp' }
  }

  throw new Error('Поддерживаются только JPEG, PNG и WebP')
}

export async function saveTelegramImage(params: {
  api: Api
  token: string
  fileId: string
  directory: string
  name: 'before' | 'after'
}): Promise<SavedImage> {
  const { api, token, fileId, directory, name } = params

  const telegramFile = await api.getFile(fileId)

  if (
    telegramFile.file_size !== undefined &&
    telegramFile.file_size > MAX_FILE_SIZE
  ) {
    throw new Error('Файл больше 15 МБ')
  }

  if (!telegramFile.file_path) {
    throw new Error('Telegram не вернул путь к файлу')
  }

  const filePath = telegramFile.file_path

  // Не допускаем неожиданных путей от внешнего сервиса.
  if (
    !/^[a-zA-Z0-9_./-]+$/.test(filePath) ||
    filePath.split('/').includes('..')
  ) {
    throw new Error('Некорректный путь Telegram-файла')
  }

  const encodedPath = filePath
    .split('/')
    .map(encodeURIComponent)
    .join('/')

  const url =
    `https://api.telegram.org/file/bot${token}/${encodedPath}`

  const response = await fetch(url, {
    signal: AbortSignal.timeout(30_000),
  })

  if (!response.ok || !response.body) {
    throw new Error('Не удалось скачать файл из Telegram')
  }

  const reader = response.body.getReader()
  const chunks: Buffer[] = []
  let totalSize = 0

  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break

      totalSize += value.byteLength

      if (totalSize > MAX_FILE_SIZE) {
        throw new Error('Файл больше 15 МБ')
      }

      chunks.push(Buffer.from(value))
    }
  } finally {
    await reader.cancel().catch(() => undefined)
    reader.releaseLock()
  }

  const buffer = Buffer.concat(chunks)

  const { format, extension } = detectImage(buffer)

  await mkdir(directory, { recursive: true })

  const filename = `${name}.${extension}`
  const destination = path.join(directory, filename)

  // Не перезаписываем существующие оригиналы.
  await writeFile(destination, buffer, { flag: 'wx' })

  return {
    filename,
    size: buffer.length,
    format,
  }
}
