import { randomUUID } from 'node:crypto'
import { json, Router, type Response } from 'express'
import type { Pool } from 'pg'
import { z } from 'zod'
import { readReviews, withReviewLock } from '../reviews/store.js'
import { contentErrors as errors, ContentError as BranchError } from '../../content-errors.js'
import { branchSlug, branchStatus, createBranch, gallery, updateBranch } from './branch-input.js'
import { type BranchChange, missingBranch, readBranches, writeBranch } from './branches.js'

const filters = z.strictObject({ status: branchStatus.optional(), q: z.string().trim().max(200).regex(/^[^\0]*$/).optional() })
const publication = z.strictObject({ status: branchStatus })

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
