import { randomUUID } from 'node:crypto'
import { link, mkdir, rename, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { createPreview, maxImageBytes, openImage, thumbnail } from '../media/images.js'
import { WorkError, type Asset } from './types.js'

export { maxImageBytes }

export function originalName(format: Asset['format']) {
  return `original.${format === 'jpeg' ? 'jpg' : format}`
}

export async function prepareImage(directory: string, buffer: Buffer, original?: string): Promise<Asset> {
  if (buffer.length > maxImageBytes) throw new WorkError(413, 'FILE_TOO_LARGE', 'Фото должно быть не больше 15 МБ.')
  if (!buffer.length) throw new WorkError(400, 'INVALID_IMAGE', 'Выберите фотографию JPG, PNG или WebP.')

  const invalidImage = new WorkError(415, 'INVALID_IMAGE', 'Нужна статичная фотография JPG, PNG или WebP без повреждений.')
  let format: Asset['format']
  let preview: Awaited<ReturnType<typeof createPreview>>
  try {
    const { image, format: candidate } = await openImage(buffer)
    format = candidate
    preview = await createPreview(image)
  } catch {
    throw invalidImage
  }

  const id = randomUUID()
  const asset = { id, format, width: preview.info.width, height: preview.info.height }
  const temporary = join(directory, `.${id}`)
  await mkdir(temporary, { recursive: true, mode: 0o700 })
  try {
    await writeFile(join(temporary, 'preview.webp'), preview.data, { mode: 0o600 })
    await thumbnail(preview.data).toFile(join(temporary, 'thumb.webp'))
    if (original) {
      await link(original, join(temporary, originalName(format)))
    } else {
      await writeFile(join(temporary, originalName(format)), buffer, { mode: 0o600 })
    }
    await writeFile(join(temporary, 'asset.json'), JSON.stringify(asset), { mode: 0o600 })
    await rename(temporary, join(directory, id))
  } catch (error) {
    await rm(temporary, { recursive: true, force: true }).catch(logCleanupError)
    throw error
  }

  return asset
}

export function logCleanupError(error: unknown) {
  console.error('Ошибка очистки файлов работ:', (error as NodeJS.ErrnoException)?.code ?? 'UNKNOWN')
}
