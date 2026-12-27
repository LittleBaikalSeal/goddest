import { randomUUID } from 'node:crypto'
import { json, Router, type Request, type Response } from 'express'
import type { Pool } from 'pg'
import { z } from 'zod'
import { ContentError, contentErrors } from '../../content-errors.js'
import { auditState, recordChange } from '../../db/audit.js'
import { saveOrder } from '../../db/order.js'
import { transaction } from '../../db/pool.js'
import { checkPublication, readPromotions, savePromotion } from './store.js'

const missing = () => new ContentError(404, 'NOT_FOUND', 'Акция не найдена.')
const publication = z.strictObject({ status: z.enum(['draft', 'published', 'hidden']) })

export function promotionsRouter(pool: Pool | undefined, admin: boolean) {
  const router = Router()
  router.use((_req, res, next) => {
    res.locals.requestId ??= randomUUID()
    res.set('Cache-Control', 'no-store')
    if (!pool) throw new ContentError(503, 'DEPENDENCY_UNAVAILABLE', 'База данных недоступна.')
    next()
  })
  router.get('/', async (_req, res) => {
    res.json({ items: await readPromotions(pool!, admin) })
  })
  router.get('/:key', async (req, res) => {
    const [item] = await readPromotions(pool!, admin, req.params.key)
    if (!item) throw missing()
    if (admin) res.set('ETag', '"' + item.revision + '"')
    res.json(item)
  })
  if (!admin) return router.use(contentErrors)

  router.use(json({ limit: '64kb' }))
  async function write(req: Request, res: Response) {
    const { mode, telegramId } = res.locals.adminSession
    const actor = { actor: mode, telegramId: telegramId?.toString(), requestId: res.locals.requestId }
    const create = req.method === 'POST'
    const remove = req.method === 'DELETE'
    const id = create ? randomUUID() : z.uuid().parse(req.params.id)
    const result = await transaction(pool!, async db => {
      let current
      if (!create) {
        if (!req.get('If-Match')) throw new ContentError(428, 'PRECONDITION_REQUIRED', 'Укажите версию акции.')
        current = (await db.query('SELECT revision,status,image_id,starts_at FROM promotions WHERE id=$1 FOR UPDATE', [id])).rows[0]
        if (!current) throw missing()
        if (req.get('If-Match') !== '"' + current.revision + '"')
          throw new ContentError(412, 'STALE_REVISION', 'Акция уже изменена. Откройте её заново.')
      }
      const before = create ? undefined : await auditState(db,'promotions',id)
      if (remove) await db.query('DELETE FROM promotions WHERE id=$1', [id])
      else if (req.method === 'PATCH') {
        const { status } = publication.parse(req.body)
        if (status === 'published') checkPublication(current.image_id, current.starts_at)
        await db.query(`UPDATE promotions SET status=$2,published_at=CASE WHEN $2='published' THEN now() END
          WHERE id=$1 AND status<>$2`, [id,status])
      } else {
        await savePromotion(db, id, req.body, current, actor.telegramId)
      }
      const row = remove ? null : (await readPromotions(db, true, id))[0]
      if (current?.revision !== row?.revision) await recordChange(db, { before,
        ...actor, action: 'promotions.' + (create ? 'create' : remove ? 'delete' : req.method === 'PATCH' ? 'status' : 'update'),
        entity: 'promotions', entityId: id, oldRevision: current?.revision, newRevision: row?.revision,
        fields: remove ? [] : Object.keys(req.body),
      })
      return row
    })
    if (!result) return res.status(204).end()
    if (create) res.status(201).location('/api/admin/v1/promotions/' + id)
    res.set('ETag', '"' + result.revision + '"').json(result)
  }
  router.patch('/order', async (req, res) => {
    const { mode, telegramId } = res.locals.adminSession
    res.json(await transaction(pool!, async db => {
      await saveOrder(db, 'promotions', req.body, {
        actor: mode, telegramId: telegramId?.toString(), requestId: res.locals.requestId,
      })
      return { items: await readPromotions(db, true) }
    }))
  })
  router.post('/', write)
  router.put('/:id', write)
  router.patch('/:id/status', write)
  router.delete('/:id', write)
  return router.use(contentErrors)
}
