import { randomUUID } from 'node:crypto'
import { Router, json, type Request, type Response } from 'express'
import type { Pool } from 'pg'
import { z } from 'zod'
import { ContentError, contentErrors } from '../../content-errors.js'
import { auditState, recordChange } from '../../db/audit.js'
import { transaction } from '../../db/pool.js'
import { checkPublication, fields, readWorks, saveWork, status } from './store.js'

const missing = () => new ContentError(404, 'NOT_FOUND', 'Работа не найдена.')
const filters = z.strictObject({ categoryId: z.uuid().optional(), serviceId: z.uuid().optional(), q: z.string().trim().max(120).optional() })

export function worksRouter(pool: Pool | undefined, admin: boolean) {
  const router = Router()
  router.use((_req, res, next) => {
    res.locals.requestId ??= randomUUID()
    res.set('Cache-Control', 'no-store')
    if (!pool) throw new ContentError(503, 'DEPENDENCY_UNAVAILABLE', 'База данных недоступна.')
    next()
  })
  router.get('/', async (req, res) => {
    const filter = (admin ? filters.extend({ status: status.optional() }) : filters).parse(req.query)
    res.json({ items: await transaction(pool!, db => readWorks(db, admin, filter)) })
  })
  router.get('/:id', async (req, res) => {
    const id = z.uuid().parse(req.params.id)
    const [item] = await transaction(pool!, db => readWorks(db, admin, { id }))
    if (!item) throw missing()
    if (admin) res.set('ETag', '"' + item.revision + '"')
    res.json(item)
  })
  if (!admin) return router.use(contentErrors)

  async function write(req: Request, res: Response) {
    const create = req.method === 'POST'
    const id = create ? z.uuidv4().optional().parse(req.body?.id) ?? randomUUID() : z.uuid().parse(req.params.id)
    const { mode, telegramId } = res.locals.adminSession
    const actor = { actor: mode, telegramId: telegramId?.toString(), requestId: res.locals.requestId }
    const result = await transaction(pool!, async db => {
      if (create) {
        const { id: _id, ...data } = fields.extend({ id: z.uuidv4().optional() }).parse(req.body)
        return saveWork(db, id, data, actor)
      }
      if (!req.get('If-Match')) throw new ContentError(428, 'PRECONDITION_REQUIRED', 'Укажите версию работы.')
      const { rows: [current] } = await db.query('SELECT revision,status FROM works WHERE id=$1 FOR UPDATE', [id])
      if (!current) throw missing()
      if (req.get('If-Match') !== '"' + current.revision + '"')
        throw new ContentError(412, 'STALE_REVISION', 'Работа уже изменена. Обновите список.')
      const before = await auditState(db,'works',id)
      if (req.method === 'DELETE') {
        await db.query('DELETE FROM works WHERE id=$1', [id])
        await recordChange(db, { before, ...actor, action: 'works.delete', entity: 'works', entityId: id,
          oldRevision: current.revision, fields: [] })
        return null
      }
      if (req.method === 'PATCH') {
        const next = z.strictObject({ status }).parse(req.body).status
        const [work] = await readWorks(db, true, { id })
        if (next === current.status) return work
        if (next === 'published') await checkPublication(db, work)
        const { rows: [updated] } = await db.query(
          `UPDATE works SET status=$2,published_at=CASE WHEN $2='published' THEN now() END WHERE id=$1 RETURNING revision`,
          [id, next])
        await recordChange(db, { before, ...actor, action: 'works.status', entity: 'works', entityId: id,
          oldRevision: current.revision, newRevision: updated.revision, fields: ['status'] })
        return (await readWorks(db, true, { id }))[0]
      }
      return saveWork(db, id, fields.parse(req.body), actor, current, before)
    })
    if (!result) return res.status(204).end()
    if (create) res.status(201).location('/api/admin/v1/works/' + id)
    res.set('ETag', '"' + result.revision + '"').json(result)
  }
  router.use(json({ limit: '32kb' }))
  router.post('/', write)
  router.put('/:id', write)
  router.patch('/:id/status', write)
  router.delete('/:id', write)
  return router.use(contentErrors)
}
