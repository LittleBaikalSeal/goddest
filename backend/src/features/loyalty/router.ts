import { randomUUID } from 'node:crypto'
import { Router, json, type Request, type Response } from 'express'
import type { Pool } from 'pg'
import { z } from 'zod'
import { ContentError, contentErrors } from '../../content-errors.js'
import { transaction } from '../../db/pool.js'
import { auditState, recordChange } from '../../db/audit.js'
import { saveOrder } from '../../db/order.js'
import { readOffers, readProgram, save, type Table } from './store.js'

const missing = () => new ContentError(404, 'NOT_FOUND', 'Запись не найдена.')
const publication = z.strictObject({ status: z.enum(['draft', 'published', 'hidden']) })
const stale = () => new ContentError(412, 'STALE_REVISION', 'Запись уже изменена. Откройте её заново.')

export function loyaltyRouter(pool: Pool | undefined, admin: boolean) {
  const router = Router()
  router.use((_req, res, next) => {
    res.locals.requestId ??= randomUUID()
    res.set('Cache-Control', 'no-store')
    if (!pool) throw new ContentError(503, 'DEPENDENCY_UNAVAILABLE', 'База данных недоступна.')
    next()
  })
  router.get('/', async (_req, res) => {
    const result = await transaction(pool!, async db => {
      const program = await readProgram(db, admin)
      if (!admin && !program) throw missing()
      return { program, offers: await readOffers(db, admin) }
    }, 'repeatable read')
    if (admin && result.program) res.set('ETag', '"' + result.program.revision + '"')
    res.json(result)
  })
  router.get('/offers/:key', async (req, res) => {
    const [row] = await transaction(pool!, db => readOffers(db, admin, req.params.key))
    if (!row) throw missing()
    if (admin) res.set('ETag', '"' + row.revision + '"')
    res.json(row)
  })
  if (!admin) return router.use(contentErrors)

  router.use(json({ limit: '384kb' }))
  router.patch('/offers/order', async (req, res) => {
    res.json(await transaction(pool!, async db => {
      await saveOrder(db, 'loyalty_offers', req.body, {
        actor: res.locals.adminSession.mode, telegramId: res.locals.adminSession.telegramId?.toString(),
        requestId: res.locals.requestId,
      })
      return { offers: await readOffers(db, true) }
    }))
  })

  function write(table: Table) {
    const single = table === 'loyalty_program'
    return async (req: Request, res: Response) => {
      const create = single ? req.method === 'PUT' && req.get('If-None-Match') === '*' : req.method === 'POST'
      const remove = req.method === 'DELETE'
      const publish = req.method === 'PATCH'
      const { mode, telegramId } = res.locals.adminSession
      const result = await transaction(pool!, async db => {
        let id = create || single ? randomUUID() : z.uuid().parse(req.params.id)
        let current
        if (single && create) {
          await db.query('LOCK TABLE loyalty_program IN SHARE ROW EXCLUSIVE MODE')
          if (await readProgram(db, true)) throw stale()
        }
        if (!create) {
          if (!req.get('If-Match')) throw new ContentError(428, 'PRECONDITION_REQUIRED', 'Укажите версию записи.')
          current = (await db.query(single ? 'SELECT id,revision FROM loyalty_program FOR UPDATE'
            : 'SELECT id,revision,points,status FROM loyalty_offers WHERE id=$1 FOR UPDATE', single ? [] : [id])).rows[0]
          if (!current) throw missing()
          if (req.get('If-Match') !== '"' + current.revision + '"') throw stale()
          id = current.id
        }
        const before = create ? undefined : await auditState(db,table,id)
        if (remove) await db.query('DELETE FROM loyalty_offers WHERE id=$1', [id])
        else if (publish) {
          const { status } = publication.parse(req.body)
          if (status === 'published' && current.points === null)
            throw new ContentError(422, 'POINTS_REQUIRED', 'Перед публикацией укажите стоимость в баллах.')
          await db.query(`UPDATE ${table} SET status=$2,published_at=CASE WHEN $2='published' THEN now() END
            WHERE id=$1 AND status<>$2`, [id, status])
        } else {
          if (current?.status === 'published' && req.body?.points === null)
            throw new ContentError(422, 'POINTS_REQUIRED', 'Укажите стоимость в баллах или сначала скройте предложение.')
          await save(db, table, id, req.body, create, telegramId?.toString())
        }
        const row = remove ? null : single ? await readProgram(db, true) : (await readOffers(db, true, id))[0]
        if (current?.revision !== row?.revision) await recordChange(db, { before,
          actor: mode, telegramId: telegramId?.toString(), requestId: res.locals.requestId,
          action: table + '.' + (create ? 'create' : remove ? 'delete' : publish ? 'status' : 'update'),
          entity: table, entityId: id, oldRevision: current?.revision, newRevision: row?.revision,
          fields: remove ? [] : Object.keys(req.body),
        })
        return row
      })
      if (!result) return res.status(204).end()
      if (create) res.status(201).location('/api/admin/v1/loyalty' + (single ? '' : '/offers/' + result.id))
      res.set('ETag', '"' + result.revision + '"').json(result)
    }
  }
  const program = write('loyalty_program')
  const offer = write('loyalty_offers')
  router.put('/', program)
  router.patch('/status', program)
  router.post('/offers', offer)
  router.put('/offers/:id', offer)
  router.patch('/offers/:id/status', offer)
  router.delete('/offers/:id', offer)
  return router.use(contentErrors)
}
