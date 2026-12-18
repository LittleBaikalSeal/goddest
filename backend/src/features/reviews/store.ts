import { createHash, randomUUID } from 'node:crypto'
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { ParsedReview, ReviewSource, StoredReview, ReviewStatus } from '../../../../shared/reviews.js'
import { storageRoot } from '../works/storage-path.js'
import { sourceLocation } from './parser.js'
import type { Pool } from 'pg'
import { reviewContacts } from '../contacts/branches.js'
import { assetAt, reviewLimits, reviewError } from './media.js'
const hash = (value: string) => createHash('sha256').update(value).digest('hex')
const directory = join(storageRoot, 'reviews'), file = join(directory, 'reviews.json')
export type State = { schemaVersion: 2; sources: ReviewSource[]; reviews: StoredReview[] }
function defaults(): State {
  const branches = [
    ['yugo-zapadnaya', 'ул. Юго-Западная, 11', '131019265778', '70000001089809751'],
    ['novosondetskiy', 'б-р Новосондецкий, 11Б', '87475383722', '70000001080165598'],
    ['ablukova', 'ул. Аблукова, 14', '85798943070', '70000001039258361'],
  ]
  return { schemaVersion: 2, reviews: [], sources: branches.flatMap(([contactId, branch, yandex, gis]) => [
    { id: 'yandex-' + yandex, provider: 'yandex' as const, contactId, branch, url: `https://yandex.ru/maps/org/${yandex}/reviews/`, enabled: true },
    { id: '2gis-' + gis, provider: '2gis' as const, contactId, branch, url: `https://2gis.ru/ulyanovsk/firm/${gis}/tab/reviews`, enabled: true },
  ]) }
}
export async function readReviews(): Promise<State> {
  try {
    const state = JSON.parse(await readFile(file, 'utf8')) as State
    if (state.schemaVersion && state.schemaVersion !== 2) throw new Error('Неподдерживаемая версия базы отзывов.')
    // Additive migration; preserve imported content, source attribution and moderation decisions.
    return { ...state, schemaVersion: 2, reviews: state.reviews.map(review => ({
      ...review,
      contactId: review.contactId ?? state.sources.find(source => source.id === review.sourceId)?.contactId,
      createdAt: review.createdAt ?? review.importedAt,
      publishedAt: review.status === 'published' ? review.publishedAt ?? review.moderatedAt ?? review.updatedAt : undefined,
    })) }
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return defaults()
    throw error
  }
}
let pending: Promise<unknown> = Promise.resolve()
// Serialize branch deletion with legacy review writes until reviews move to PostgreSQL.
export function withReviewLock<T>(task: () => Promise<T>) {
  const operation = pending.catch(() => {}).then(task)
  pending = operation
  return operation
}
export function mutate<T>(change: (state: State) => T | Promise<T>) {
  return withReviewLock(async () => {
    const state = await readReviews(), result = await change(state)
    await mkdir(directory, { recursive: true })
    const temporary = join(directory, randomUUID() + '.tmp')
    try { await writeFile(temporary, JSON.stringify(state), { mode: 0o600 }); await rename(temporary, file) }
    finally { await rm(temporary, { force: true }) }
    return result
  })
}
export const listSources = async () => (await readReviews()).sources
export const listReviews = async () => (await readReviews()).reviews.sort((a, b) => b.importedAt.localeCompare(a.importedAt))
export async function publishedReviews(pool?: Pool) {
  const contacts = await reviewContacts(pool)
  const state = await readReviews()
  return state.reviews.filter(review => review.status === 'published').sort((a, b) => b.importedAt.localeCompare(a.importedAt)).map(review => {
    const { id, externalId, author, text, rating, date, avatar, source, sourceUrl, photos, video, publishedAt } = review
    const contactId = review.contactId ?? state.sources.find(item => item.id === review.sourceId)?.contactId
    const contact = contacts.find(item => item.id === contactId)
    return { id, externalId, author, text, rating, date, avatar, source, sourceUrl, contactId: contact?.id,
      branch: contact?.address ?? '', photos, video, publishedAt }
  })
}

export function saveSource(input: { url: string; contactId: string }, pool?: Pool) {
  return mutate(async state => {
    const contact = (await reviewContacts(pool)).find(item => item.id === input?.contactId)
    if (!contact) throw reviewError(400, 'Выберите существующий филиал из раздела «Контакты».')
    const location = sourceLocation(input.url)
    const source: ReviewSource = { id: location.provider + '-' + location.externalId, provider: location.provider,
      url: location.url, contactId: contact.id, branch: contact.address, enabled: true }
    if (state.sources.some(item => item.id === source.id)) throw new Error('Этот источник уже добавлен.')
    state.sources.push(source)
    return source
  })
}
export function enableSource(id: string, enabled: boolean) {
  return mutate(state => {
    const source = state.sources.find(item => item.id === id)
    if (!source) throw new Error('Источник не найден.')
    source.enabled = enabled
    return source
  })
}
export function sourceResult(id: string, fields: Partial<Pick<ReviewSource, 'lastAttempt' | 'lastSuccess' | 'error' | 'imported'>>) {
  return mutate(state => { const source = state.sources.find(item => item.id === id); if (source) Object.assign(source, fields) })
}
export function importReviews(source: ReviewSource, rows: ParsedReview[]) {
  return mutate(state => {
    let added = 0, changed = 0
    for (const row of rows) {
      const id = hash(source.id + ':' + row.externalId), contentHash = hash(JSON.stringify(row))
      const previous = state.reviews.find(review => review.id === id)
      if (previous?.contentHash === contentHash) continue
      const now = new Date().toISOString()
      const entry: StoredReview = { ...row, id, source: source.provider, sourceId: source.id, branch: source.branch, sourceUrl: source.url,
        contentHash, status: 'pending', revision: randomUUID(), importedAt: previous?.importedAt ?? now, updatedAt: now }
      if (previous) { Object.assign(previous, entry, { moderatedAt: undefined }); changed++ }
      else { state.reviews.push(entry); added++ }
    }
    return { added, changed, received: rows.length }
  })
}
export function moderateReview(id: string, revision: string, status: ReviewStatus, pool?: Pool) {
  return mutate(async state => {
    const review = state.reviews.find(item => item.id === id)
    if (!review) throw Object.assign(new Error('Отзыв не найден.'), { status: 404 })
    if (review.revision !== revision) throw Object.assign(new Error('Отзыв изменился. Обновите список перед одобрением.'), { status: 409 })
    if (status === 'published' && review.sourceId === 'manual') {
      if (!(await reviewContacts(pool)).some(item => item.id === review.contactId)) throw reviewError(400, 'Выберите существующий филиал.')
    }
    review.status = status
    review.updatedAt = new Date().toISOString()
    review.publishedAt = status === 'published' ? review.publishedAt ?? review.updatedAt : undefined
    review.revision = randomUUID()
    review.moderatedAt = new Date().toISOString()
    return review
  })
}

export function saveManualReview(id: string, input: unknown, pool?: Pool) {
  return mutate(async state => {
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(id)) throw reviewError(400, 'Некорректный идентификатор.')
    if (!input || typeof input !== 'object' || Array.isArray(input)) throw reviewError(400, 'Проверьте поля отзыва.')
    const data = input as Record<string, unknown>
    const previous = state.reviews.find(item => item.id === id)
    if (previous && previous.sourceId !== 'manual') throw reviewError(400, 'Для импортированных отзывов доступна модерация.')
    if (data.revision !== (previous?.revision ?? null)) throw reviewError(409, 'Отзыв изменился. Откройте свежую версию из списка.')
    const contact = (await reviewContacts(pool)).find(item => item.id === data.contactId)
    if (!contact) throw reviewError(400, 'Выберите существующий филиал.')
    const source = data.source ?? previous?.source ?? 'manual'
    if (source !== 'manual' && source !== 'yandex' && source !== '2gis') throw reviewError(400, 'Выберите сервис: Яндекс, 2ГИС или без сервиса.')
    if (typeof data.rating !== 'number' || !Number.isFinite(data.rating) || data.rating < 1 || data.rating > 5) throw reviewError(400, 'Укажите оценку от 1 до 5, например 4,5.')
    if (typeof data.text !== 'string' || data.text.length > reviewLimits.text) throw reviewError(400, `Текст должен быть не длиннее ${reviewLimits.text} символов.`)
    if (!Array.isArray(data.photos) || data.photos.length > reviewLimits.photos || new Set(data.photos).size !== data.photos.length) throw reviewError(400, 'Проверьте количество фотографий.')
    const photos = await Promise.all(data.photos.map(async asset => {
      if (typeof asset !== 'string') throw reviewError(400, 'Некорректная фотография.')
      const media = (await assetAt(id, asset)).asset
      if (media.kind !== 'photo') throw reviewError(400, 'Ожидается фотография.')
      return media
    }))
    if (data.video !== null && typeof data.video !== 'string') throw reviewError(400, 'Проверьте видео.')
    const video = data.video ? (await assetAt(id, data.video as string)).asset : undefined
    if (video && video.kind !== 'video') throw reviewError(400, 'Ожидается видео.')
    if (!data.text.trim() && !photos.length && !video) throw reviewError(400, 'Добавьте текст, фотографии или видео.')
    if (data.status !== 'pending' && data.status !== 'published') throw reviewError(400, 'Проверьте статус публикации.')
    const now = new Date().toISOString()
    const review: StoredReview = { id, externalId: id, author: 'Отзыв пациента', source, sourceId: 'manual', sourceUrl: '',
      branch: contact.address, contactId: contact.id, rating: data.rating, text: data.text.trim(), photos, video,
      date: previous?.date ?? now.slice(0, 10), createdAt: previous?.createdAt ?? now, importedAt: previous?.importedAt ?? now,
      updatedAt: now, publishedAt: data.status === 'published' ? previous?.publishedAt ?? now : undefined,
      revision: randomUUID(), contentHash: '', status: data.status }
    if (previous) state.reviews[state.reviews.indexOf(previous)] = review
    else state.reviews.push(review)
    return review
  })
}
export function deleteReview(id: string, revision: unknown) {
  return mutate(state => {
    const index = state.reviews.findIndex(item => item.id === id)
    if (index < 0) throw reviewError(404, 'Отзыв не найден.')
    if (state.reviews[index].revision !== revision) throw reviewError(409, 'Отзыв изменился. Обновите список.')
    state.reviews.splice(index, 1)
  })
}
