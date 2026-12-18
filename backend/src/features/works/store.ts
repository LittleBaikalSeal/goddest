import { randomUUID } from 'node:crypto'
import { mkdir, readFile, readdir, rename, rm, stat, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { defaultTransform, fillsFrame, type ImageTransform } from '../../../../shared/work-frame.mjs'
import { logCleanupError, originalName, prepareImage } from './images.js'
import { storageRoot, worksRoot } from './storage-path.js'
import { WorkError, type Asset, type Side, type Work, type WorkPhoto } from './types.js'

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/
const trashRoot = join(storageRoot, 'trash', 'works')
const cleanupAge = 12 * 60 * 60 * 1000
const notFound = () => new WorkError(404, 'NOT_FOUND', 'Работа или фотография не найдена.')
const invalid = (message: string) => new WorkError(400, 'INVALID_WORK', message)

let pending: Promise<unknown> = Promise.resolve()

function mutate<T>(action: () => Promise<T>) {
  const operation = pending.then(action, action)
  pending = operation
  return operation
}

function folder(id: string) {
  if (!uuid.test(id)) throw notFound()
  return join(worksRoot, id)
}

async function ifExists<T>(read: () => Promise<T>) {
  try {
    return await read()
  } catch (error) {
    if ((error as NodeJS.ErrnoException)?.code !== 'ENOENT') throw error
  }
}

async function readJson<T>(path: string): Promise<T | undefined> {
  const file = await ifExists(() => readFile(path, 'utf8'))
  return file === undefined ? undefined : JSON.parse(file)
}

function readWork(id: string) {
  return readJson<Work>(join(folder(id), 'entry.json'))
}

async function writeWork(work: Work) {
  const directory = folder(work.id)
  const temp = join(directory, `.${work.revision}.json`)
  try {
    await writeFile(temp, JSON.stringify(work, null, 2), { flag: 'wx', mode: 0o600 })
    await rename(temp, join(directory, 'entry.json'))
  } catch (error) {
    await rm(temp, { force: true }).catch(logCleanupError)
    throw error
  }
  return work
}

async function assetAt(id: string, assetId: string) {
  if (!uuid.test(assetId)) throw notFound()
  const directory = join(folder(id), 'media', assetId)
  const asset = await readJson<Asset>(join(directory, 'asset.json'))
  if (!asset) throw notFound()
  return { asset, directory }
}

type LegacyWork = {
  status?: string
  category?: string
  createdAt?: string
  images?: Record<Side, { filename?: string }>
}

const legacyCategories: Record<string, string> = { lips: 'Губы', nose: 'Нос', chin: 'Подбородок', oval: 'Овал лица' }

async function importLegacy(id: string) {
  const directory = folder(id)
  const legacy = await readJson<LegacyWork>(join(directory, 'metadata.json'))
  const before = legacy?.images?.before?.filename
  const after = legacy?.images?.after?.filename
  if (!before || !after || !/^before\.(jpg|png|webp)$/.test(before) || !/^after\.(jpg|png|webp)$/.test(after)) return
  async function importPhoto(filename: string): Promise<WorkPhoto> {
    const source = join(directory, filename)
    return {
      asset: await prepareImage(join(directory, 'media'), await readFile(source), source),
      transform: defaultTransform,
    }
  }
  const createdAt = legacy?.createdAt && Number.isFinite(Date.parse(legacy.createdAt))
    ? legacy.createdAt
    : new Date().toISOString()
  return writeWork({
    id, title: 'Работа из Telegram', service: '', category: legacyCategories[legacy?.category ?? ''] || '',
    description: '', position: 0, status: 'draft',
    before: await importPhoto(before), after: await importPhoto(after),
    createdAt, updatedAt: createdAt, revision: randomUUID(),
  })
}

async function getWorks(includeLegacy = false) {
  const dirs = await ifExists(() => readdir(worksRoot, { withFileTypes: true })) ?? []
  const works: Work[] = []
  for (const dir of dirs) {
    if (!dir.isDirectory() || !uuid.test(dir.name)) continue
    const saved = await readWork(dir.name)
    const work = saved ?? (includeLegacy ? await importLegacy(dir.name).catch((error: unknown) => {
      logCleanupError(error)
      return undefined
    }) : undefined)
    if (work) works.push(work)
  }
  return works.sort((a, b) => a.position - b.position || b.createdAt.localeCompare(a.createdAt) || a.id.localeCompare(b.id))
}

async function cleanup(works: Work[]) {
  const trash = await ifExists(() => readdir(trashRoot)) ?? []
  for (const entry of trash) {
    if (uuid.test(entry)) await rm(join(trashRoot, entry), { recursive: true, force: true }).catch(logCleanupError)
  }

  const saved = new Map(works.map((work) => [work.id, new Set([work.before.asset.id, work.after.asset.id])]))
  const dirs = await ifExists(() => readdir(worksRoot, { withFileTypes: true })) ?? []
  const now = Date.now()
  for (const dir of dirs) {
    if (!dir.isDirectory() || !uuid.test(dir.name)) continue
    const media = join(folder(dir.name), 'media')
    for (const name of await ifExists(() => readdir(media)) ?? []) {
      if (!uuid.test(name.replace(/^\./, '')) || saved.get(dir.name)?.has(name)) continue
      const path = join(media, name)
      const modified = await ifExists(() => stat(path))
      if (modified && now - modified.mtimeMs > cleanupAge) {
        await rm(path, { recursive: true, force: true }).catch(logCleanupError)
      }
    }
  }
}

export function cleanupWorkMedia() {
  return mutate(async () => cleanup(await getWorks()))
}

export function listAdminWorks() {
  return mutate(async () => {
    const works = await getWorks(true)
    await cleanup(works).catch(logCleanupError)
    return works
  })
}

export async function listPublishedWorks() {
  return (await getWorks()).filter((work) => work.status === 'published')
}

export function stagePhoto(id: string, bytes: Buffer) {
  return mutate(() => prepareImage(join(folder(id), 'media'), bytes))
}

function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw invalid('Проверьте поля работы.')
  return value as Record<string, unknown>
}

function text(value: unknown, length: number, label: string, required = false) {
  if (typeof value !== 'string' || value.length > length || (required && !value.trim())) {
    throw invalid(`Проверьте поле «${label}».`)
  }
  return value.trim()
}

async function validatePhoto(id: string, value: unknown): Promise<WorkPhoto> {
  const photo = object(value)
  if (typeof photo.assetId !== 'string') throw invalid('Загрузите обе фотографии.')
  const { asset } = await assetAt(id, photo.assetId)
  const { offsetX, offsetY, scale, rotation } = object(photo.transform)
  if (typeof offsetX !== 'number' || typeof offsetY !== 'number' || typeof scale !== 'number' || typeof rotation !== 'number') {
    throw invalid('Проверьте параметры кадрирования.')
  }
  const transform: ImageTransform = { offsetX, offsetY, scale, rotation }
  if (!fillsFrame(asset, transform)) throw invalid('Кадр должен быть целиком заполнен фотографией.')
  return { asset, transform }
}

export function saveWork(id: string, input: unknown) {
  return mutate(async () => {
    const data = object(input)
    const previous = await readWork(id)
    if (data.revision !== (previous?.revision ?? null)) {
      throw new WorkError(409, 'EDIT_CONFLICT', 'Работа уже изменилась. Откройте свежую версию из списка.')
    }

    const { position, status } = data
    if (typeof position !== 'number' || !Number.isSafeInteger(position) || position < 0 || position > 99999) {
      throw invalid('Порядок должен быть целым числом от 0 до 99999.')
    }
    if (status !== 'draft' && status !== 'published') throw invalid('Проверьте статус работы.')

    const title = text(data.title, 120, 'Название', true)
    const service = text(data.service, 160, 'Услуга', status === 'published')
    const category = text(data.category, 100, 'Категория', status === 'published')
    const description = text(data.description, 2000, 'Описание')
    const before = await validatePhoto(id, data.before)
    const after = await validatePhoto(id, data.after)
    if (before.asset.id === after.asset.id) throw invalid('Загрузите отдельное фото для каждой стороны.')
    const now = new Date().toISOString()

    return writeWork({
      id, title, service, category, description, position, status, before, after,
      ...(previous?.consent !== undefined && { consent: previous.consent }),
      createdAt: previous?.createdAt ?? now, updatedAt: now, revision: randomUUID(),
    })
  })
}

export function deleteWork(id: string, revision: unknown) {
  return mutate(async () => {
    const work = await readWork(id)
    if (!work) throw notFound()
    if (work.revision !== revision) throw new WorkError(409, 'EDIT_CONFLICT', 'Работа уже изменилась. Обновите список.')
    await mkdir(trashRoot, { recursive: true, mode: 0o700 })
    const trash = join(trashRoot, randomUUID())
    await rename(folder(id), trash)
    await rm(trash, { recursive: true, force: true }).catch(logCleanupError)
  })
}

export async function adminMedia(id: string, assetId: string, variant: string) {
  const { directory, asset } = await assetAt(id, assetId)
  switch (variant) {
    case 'preview': return { directory, filename: 'preview.webp' }
    case 'thumb': return { directory, filename: 'thumb.webp' }
    case 'original': return { directory, filename: originalName(asset.format) }
    default: throw notFound()
  }
}

export async function publishedMedia(id: string, side: string, assetId: string) {
  const work = await readWork(id)
  if (work?.status !== 'published' || (side !== 'before' && side !== 'after') || work[side].asset.id !== assetId) {
    throw notFound()
  }
  return adminMedia(id, assetId, 'preview')
}
