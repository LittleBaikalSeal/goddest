import { randomUUID } from 'node:crypto'
import { link, mkdir, rename, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import sharp, { type Sharp } from 'sharp'
import { WorkError, type Asset } from './types.js'

export const maxImageBytes = 15 * 1024 * 1024

export function originalName(format: Asset['format']) {
  return `original.${format === 'jpeg' ? 'jpg' : format}`
}

export async function prepareImage(directory: string, buffer: Buffer, original?: string): Promise<Asset> {
  if (buffer.length > maxImageBytes) throw new WorkError(413, 'FILE_TOO_LARGE', 'Фото должно быть не больше 15 МБ.')
  if (!buffer.length) throw new WorkError(400, 'INVALID_IMAGE', 'Выберите фотографию JPG, PNG или WebP.')

  const image = sharp(buffer, { limitInputPixels: 40_000_000, failOn: 'warning' })
  const invalidImage = new WorkError(415, 'INVALID_IMAGE', 'Нужна статичная фотография JPG, PNG или WebP без повреждений.')
  let format: Asset['format']
  let preview: Awaited<ReturnType<typeof createPreview>>
  try {
    const metadata = await image.metadata()
    const candidate = metadata.format
    if ((candidate !== 'jpeg' && candidate !== 'png' && candidate !== 'webp') || (metadata.pages ?? 1) !== 1) throw invalidImage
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
    await sharp(preview.data).resize({ width: 360, height: 360, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 72 }).toFile(join(temporary, 'thumb.webp'))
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

function createPreview(image: Sharp) {
  return image.autoOrient().flatten({ background: '#8c9a8c' })
    .resize({ width: 1920, height: 1920, fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 86 }).toBuffer({ resolveWithObject: true })
}

export function logCleanupError(error: unknown) {
  console.error('Ошибка очистки файлов работ:', (error as NodeJS.ErrnoException)?.code ?? 'UNKNOWN')
}
