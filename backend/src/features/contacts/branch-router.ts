import { randomUUID } from 'node:crypto'
import { json, Router, type ErrorRequestHandler, type Response } from 'express'
import type { Pool } from 'pg'
import { z } from 'zod'
import { readReviews, withReviewLock } from '../reviews/store.js'
import { logger } from '../../logger.js'
import { branchSlug, branchStatus, createBranch, gallery, updateBranch } from './branch-input.js'
import { type BranchChange, BranchError, missingBranch, readBranches, writeBranch } from './branches.js'

const filters = z.strictObject({ status: branchStatus.optional(), q: z.string().trim().max(200).regex(/^[^\0]*$/).optional() })
const publication = z.strictObject({ status: branchStatus })

const errors: ErrorRequestHandler = (error, req, res, next) => {
  if (res.headersSent) { next(error); return }
  const requestId = res.locals.requestId
  if (error instanceof z.ZodError) {
    const fields = Object.fromEntries(error.issues.map(issue => [issue.path.join('.') || 'body', issue.message]))
    res.status(422).json({ error: { code: 'VALIDATION_FAILED', message: 'Проверьте поля филиала.', fields, requestId } })
    return
  }
  let failure: BranchError
  if (error instanceof BranchError) failure = error
  else if (error.type === 'entity.too.large') failure = new BranchError(413, 'FILE_TOO_LARGE', 'Запрос слишком большой.')
  else if (error.status === 415) failure = new BranchError(415, 'UNSUPPORTED_MEDIA_TYPE', 'Нужен JSON в кодировке UTF-8.')
  else if (error.type === 'entity.parse.failed' || error instanceof URIError) {
    failure = new BranchError(400, 'BAD_REQUEST', 'Некорректный запрос.')
  } else if (error.code === '23505') {
    if (error.constraint === 'branches_pkey' && z.uuidv4().safeParse(req.body?.id).success) {
      res.location('/api/admin/v1/branches/' + req.body.id)
    }
    failure = new BranchError(409, 'DUPLICATE', 'Такой идентификатор или адрес страницы уже используется.')
  } else if (error.code === '23503') failure = new BranchError(409, 'IN_USE', 'Изменились связанные записи.')
  else if (error.code === '55P03') failure = new BranchError(409, 'BUSY', 'Повторите запрос позже.')
  else {
    logger.error({ requestId, code: error.code }, 'Ошибка операции с филиалом')
    failure = /^(08|53|57|E[A-Z])/.test(error.code) || error.message?.includes('connection timeout')
      ? new BranchError(503, 'DEPENDENCY_UNAVAILABLE', 'База данных недоступна.')
      : new BranchError(500, 'INTERNAL', 'Не удалось выполнить операцию.')
  }
  res.status(failure.status).json({ error: { code: failure.code, message: failure.message, requestId, ...failure.details } })
}

export function branchRouter(pool: Pool | undefined, admin: boolean) {
  const router = Router()
  router.use((_req, res, next) => {
    res.locals.requestId ??= randomUUID()
    res.set('Cache-Control', 'no-store')
    if (!pool) throw new BranchError(503, 'DEPENDENCY_UNAVAILABLE', 'База данных не настроена.')
    next()
  })
  router.get('/', async (req, res) => {
    const filter = admin ? filters.parse(req.query) : {}
    res.json({ items: await readBranches(pool!, admin, filter) })
  })
  router.get('/:key', async (req, res) => {
    const key = (admin ? z.uuid() : branchSlug).safeParse(req.params.key)
    if (!key.success) throw missingBranch()
    const [branch] = await readBranches(pool!, admin, { key: key.data })
    if (!branch) throw missingBranch()
    if (admin) res.set('ETag', '"' + branch.revision + '"')
    res.json(branch)
  })
  if (!admin) return router.use(errors)

  const body = json({ limit: '64kb' })
  async function save(res: Response, change: BranchChange) {
    const { req, locals } = res
    const id = change.action === 'create' ? (change.data.id ?? randomUUID()) : z.uuid().parse(req.params.id)
    const { mode, telegramId } = locals.adminSession
    const branch = await writeBranch(pool!, id, {
      actor: mode, telegramId: telegramId?.toString(), requestId: locals.requestId,
    }, req.get('If-Match'), change)
    if (!branch) { res.status(204).end(); return }
    if (change.action === 'create') res.status(201).location('/api/admin/v1/branches/' + id)
    res.set('ETag', '"' + branch.revision + '"').json(branch)
  }
  router.post('/', body, (req, res) => save(res, { action: 'create', data: createBranch.parse(req.body) }))
  router.put('/:id', body, (req, res) => save(res, { action: 'update', data: updateBranch.parse(req.body) }))
  router.put('/:id/media', body, (req, res) => save(res, { action: 'gallery', data: gallery.parse(req.body) }))
  router.patch('/:id/status', body, (req, res) => save(res, { action: 'status', data: publication.parse(req.body) }))
  router.delete('/:id', (_req, res) => withReviewLock(async () => {
    const { reviews, sources } = await readReviews()
    const linked = new Set([...reviews, ...sources].map(item => item.contactId))
    await save(res, { action: 'delete', data: null, linked })
  }))
  return router.use(errors)
}
