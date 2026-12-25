import sharp, { type Sharp } from 'sharp'
import { MediaError } from './files.js'

export const maxImageBytes = 15 * 1024 * 1024

export async function openImage(input: Buffer | string) {
  const image = sharp(input, { limitInputPixels: 40_000_000, failOn: 'warning' })
  const { format, pages, autoOrient } = await image.metadata()
  if ((format !== 'jpeg' && format !== 'png' && format !== 'webp') || (pages ?? 1) !== 1) {
    throw new Error('Unsupported image')
  }
  return { image, format, ...autoOrient }
}

export function createPreview(image: Sharp) {
  return image.autoOrient().flatten({ background: '#8c9a8c' })
    .resize({ width: 1920, height: 1920, fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 86 }).toBuffer({ resolveWithObject: true })
}

export function thumbnail(preview: Buffer) {
  return sharp(preview).resize({ width: 360, height: 360, fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 72 })
}

export async function renderImage(path: string, purpose: string) {
  try {
    const { image, format, width, height } = await openImage(path)
    const work = purpose === 'work' || purpose === 'review'
    const portrait = purpose === 'portrait'
    const preview = work ? await createPreview(image) : await image.autoOrient()
      .resize({ width: portrait ? 1440 : 1920, withoutEnlargement: true })
      .webp(purpose === 'article' ? { quality: 90, smartSubsample: true } : { quality: 82 })
      .toBuffer({ resolveWithObject: true })
    const variants = [{ profile: work ? 'work-preview' : portrait ? 'portrait' : 'image', ...preview }]
    if (purpose === 'work' || purpose === 'price' || purpose === 'card') {
      variants.push({ profile: 'thumb', ...await thumbnail(preview.data).toBuffer({ resolveWithObject: true }) })
    }
    return { width, height, mime: 'image/' + format, variants }
  } catch {
    throw new MediaError(415, 'INVALID_MEDIA', 'Нужно статичное изображение JPEG, PNG или WebP до 40 Мп.')
  }
}
