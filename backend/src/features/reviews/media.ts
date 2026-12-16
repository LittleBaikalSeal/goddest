import { randomUUID } from 'node:crypto'
import { createWriteStream } from 'node:fs'
import { mkdir, open, readFile, readdir, rename, rm, stat, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { Transform, type Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import type { ReviewLimits, ReviewMedia } from '../../../../shared/review-media.js'
import { maxImageBytes, prepareImage } from '../works/images.js'
import { storageRoot } from '../works/storage-path.js'
import { mutate, readReviews, type State } from './store.js'

function limit(name: string, fallback: number, max: number) {
  const value = Number(process.env[name] ?? fallback)
  if (!Number.isSafeInteger(value) || value < 1 || value > max) throw new Error(`Проверьте ${name}: допустимо 1–${max}.`)
  return value
}
export const reviewLimits: ReviewLimits = {
  photoBytes: limit('REVIEW_PHOTO_BYTES', maxImageBytes, maxImageBytes),
  videoBytes: limit('REVIEW_VIDEO_BYTES', 300 * 1024 * 1024, 2 * 1024 ** 3),
  photos: limit('REVIEW_MAX_PHOTOS', 10, 30), text: limit('REVIEW_TEXT_LENGTH', 10000, 30000),
  stagedHours: limit('REVIEW_STAGED_HOURS', 24, 168),
}
const root = join(storageRoot, 'reviews', 'media')
const uploads = join(storageRoot, 'reviews', 'uploads')
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/
export const reviewError = (status: number, message: string) => Object.assign(new Error(message), { status })
const missing = () => reviewError(404, 'Медиафайл не найден.')
function folder(id: string) {
  if (!uuid.test(id)) throw missing()
  return join(root, id)
}
export async function assetAt(id: string, assetId: string): Promise<{ directory: string; asset: ReviewMedia; filename: string }> {
  if (!uuid.test(assetId)) throw missing()
  const directory = join(folder(id), assetId)
  try {
    const asset: ReviewMedia = JSON.parse(await readFile(join(directory, 'review-media.json'), 'utf8'))
    return { directory, asset, filename: asset.kind === 'photo' ? 'preview.webp' : 'video.mp4' }
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') throw missing()
    throw error
  }
}
function referenced(state: State, id: string, assetId: string) {
  return state.reviews.some(review => review.id === id && (review.photos?.some(photo => photo.id === assetId) || review.video?.id === assetId))
}

// Parse bounded ISO-BMFF boxes rather than trusting extension/MIME or buffering the video.
export async function inspectVideo(path: string): Promise<{ width: number; height: number }> {
  const file = await open(path, 'r')
  try {
    const size = (await file.stat()).size
    async function bytes(offset: number, length: number) {
      const buffer = Buffer.alloc(length)
      if ((await file.read(buffer, 0, length, offset)).bytesRead !== length) throw reviewError(415, 'Повреждённый видеофайл.')
      return buffer
    }
    let boxes = 0
    async function children(start: number, end: number) {
      const result: { type: string; start: number; end: number }[] = []
      while (start < end) {
        if (++boxes > 20000 || end - start < 8) throw reviewError(415, 'Некорректный видеоконтейнер.')
        const head = await bytes(start, 8)
        let length = head.readUInt32BE(0), header = 8
        if (length === 1) { length = Number((await bytes(start + 8, 8)).readBigUInt64BE()); header = 16 }
        if (length === 0) length = end - start
        if (!Number.isSafeInteger(length) || length < header || start + length > end) throw reviewError(415, 'Повреждённый видеоконтейнер.')
        result.push({ type: head.toString('ascii', 4, 8), start: start + header, end: start + length })
        start += length
      }
      return result
    }
    const top = await children(0, size)
    const brand = top[0]
    if (brand?.type !== 'ftyp' || brand.end - brand.start < 8 || brand.end - brand.start > 1024) throw reviewError(415, 'Выберите видео MP4 или MOV (H.264, HEVC, AV1).')
    const brands = (await bytes(brand.start, brand.end - brand.start)).toString('ascii')
    if (!/isom|iso[2-9]|mp4[12]|avc1|M4V |qt  /.test(brands)) throw reviewError(415, 'Неподдерживаемый тип видео.')
    const movie = top.find(box => box.type === 'moov')
    if (!movie || !top.some(box => box.type === 'mdat' && box.end > box.start)) throw reviewError(415, 'Видео не содержит медиаданных.')
    for (const track of (await children(movie.start, movie.end)).filter(box => box.type === 'trak')) {
      const mdia = (await children(track.start, track.end)).find(box => box.type === 'mdia')
      if (!mdia) continue
      const media = await children(mdia.start, mdia.end)
      const handler = media.find(box => box.type === 'hdlr')
      if (!handler || handler.end - handler.start < 12 || (await bytes(handler.start + 8, 4)).toString() !== 'vide') continue
      const minf = media.find(box => box.type === 'minf')
      const stbl = minf && (await children(minf.start, minf.end)).find(box => box.type === 'stbl')
      const stsd = stbl && (await children(stbl.start, stbl.end)).find(box => box.type === 'stsd')
      if (!stsd || stsd.end - stsd.start < 8) continue
      const entries = await children(stsd.start + 8, stsd.end)
      for (const entry of entries) {
        if (!['avc1', 'avc3', 'hvc1', 'hev1', 'av01', 'vp09'].includes(entry.type) || entry.end - entry.start < 78) continue
        const dimensions = await bytes(entry.start + 24, 4)
        const width = dimensions.readUInt16BE(), height = dimensions.readUInt16BE(2)
        if (width > 0 && height > 0 && width <= 16384 && height <= 16384) return { width, height }
      }
    }
    throw reviewError(415, 'Не найдена поддерживаемая видеодорожка. Используйте MP4/MOV с H.264, HEVC или AV1.')
  } finally { await file.close() }
}

let activeUploads = 0
export async function stageReviewMedia(id: string, kind: string, stream: Readable, contentLength?: string) {
  folder(id)
  if (kind !== 'photo' && kind !== 'video') throw reviewError(400, 'Выберите тип медиа.')
  const max = kind === 'photo' ? reviewLimits.photoBytes : reviewLimits.videoBytes
  if (contentLength && Number(contentLength) > max) throw reviewError(413, `Файл должен быть не больше ${Math.floor(max / 1024 ** 2)} МБ.`)
  if (activeUploads >= 2) throw reviewError(429, 'Сервер принимает другие файлы. Повторите загрузку.')
  activeUploads++
  const temp = join(uploads, randomUUID() + '.part')
  try {
    await mkdir(uploads, { recursive: true, mode: 0o700 })
    let received = 0
    const counter = new Transform({ transform(chunk, _encoding, done) {
      received += chunk.length
      done(received > max ? reviewError(413, `Файл должен быть не больше ${Math.floor(max / 1024 ** 2)} МБ.`) : null, chunk)
    } })
    await pipeline(stream, counter, createWriteStream(temp, { flags: 'wx', mode: 0o600 }))
    if (!received) throw reviewError(400, 'Выберите непустой файл.')
    const dimensions = kind === 'video' ? await inspectVideo(temp) : undefined
    return await mutate(async state => {
      const directory = folder(id)
      const record = state.reviews.find(review => review.id === id)
      if (record && record.sourceId !== 'manual') throw reviewError(400, 'Нельзя добавлять медиа к импортированному отзыву.')
      const existing = await readdir(directory).catch((error: NodeJS.ErrnoException) => { if (error.code === 'ENOENT') return []; throw error })
      if (existing.length >= reviewLimits.photos * 2 + 2) throw reviewError(400, 'Сохраните отзыв или удалите лишние медиа перед загрузкой.')
      let asset: ReviewMedia
      if (kind === 'photo') {
        const image = await prepareImage(directory, await readFile(temp))
        asset = { id: image.id, kind, mime: 'image/webp', width: image.width, height: image.height, url: `/api/reviews/${id}/media/${image.id}` }
      } else {
        const assetId = randomUUID()
        const temporary = join(directory, '.' + assetId)
        await mkdir(temporary, { recursive: true, mode: 0o700 })
        try {
          await rename(temp, join(temporary, 'video.mp4'))
          await rename(temporary, join(directory, assetId))
        } catch (error) { await rm(temporary, { recursive: true, force: true }); throw error }
        asset = { id: assetId, kind, mime: 'video/mp4', ...dimensions!, url: `/api/reviews/${id}/media/${assetId}` }
      }
      try { await writeFile(join(directory, asset.id, 'review-media.json'), JSON.stringify(asset), { mode: 0o600, flag: 'wx' }) }
      catch (error) { await rm(join(directory, asset.id), { recursive: true, force: true }); throw error }
      return asset
    })
  } finally {
    activeUploads--
    await rm(temp, { force: true })
  }
}

export function removeUnusedMedia(id: string, ids: string[], strict = false) {
  return mutate(async state => {
    for (const assetId of ids) {
      if (!uuid.test(assetId)) throw missing()
      if (referenced(state, id, assetId)) {
        if (strict) throw reviewError(409, 'Сначала сохраните отзыв без этого файла.')
        continue
      }
      await rm(join(folder(id), assetId), { recursive: true, force: true })
    }
  })
}

export async function publicReviewMedia(id: string, assetId: string) {
  const state = await readReviews()
  if (!state.reviews.some(review => review.id === id && review.status === 'published') || !referenced(state, id, assetId)) throw missing()
  return assetAt(id, assetId)
}
export function cleanupReviewMedia() {
  return mutate(async state => {
    const stale = Date.now() - reviewLimits.stagedHours * 3600000
    const list = async (directory: string) => readdir(directory).catch((error: NodeJS.ErrnoException) => { if (error.code === 'ENOENT') return []; throw error })
    for (const name of await list(uploads)) {
      const path = join(uploads, name)
      if ((await stat(path)).mtimeMs < stale) await rm(path, { force: true })
    }
    for (const id of await list(root)) {
      if (!uuid.test(id)) continue
      for (const name of await list(folder(id))) {
        if (!uuid.test(name.replace(/^\./, '')) || referenced(state, id, name)) continue
        const path = join(folder(id), name)
        if ((await stat(path)).mtimeMs < stale) await rm(path, { recursive: true, force: true })
      }
      if (!(await list(folder(id))).length) await rm(folder(id), { recursive: true, force: true })
    }
  })
}
