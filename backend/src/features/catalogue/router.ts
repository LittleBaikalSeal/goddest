import { saveOrder } from '../../db/order.js'
import { randomUUID } from 'node:crypto'
import { Router, json, type Request, type Response } from 'express'
import type { Pool } from 'pg'
import { z } from 'zod'
import { ContentError, contentErrors } from '../../content-errors.js'
import { transaction } from '../../db/pool.js'
import { recordChange } from '../../db/audit.js'
import { catalogue, save, tables, type Resource } from './store.js'

const missing = () => new ContentError(404, 'NOT_FOUND', 'Запись не найдена.')
const publication = z.strictObject({ status: z.enum(['draft', 'published', 'hidden']) })
const filter = z.strictObject({
  categoryId: z.uuid().optional(),
  specialistId: z.uuid().optional(),
  branchId: z.uuid().optional(),
  q: z.string().trim().max(120).optional(),
})

export function catalogueRouter(pool: Pool | undefined, admin: boolean) {
  const router = Router()
  const keys = Object.keys(tables) as Resource[]
  router.use(['/catalogue', ...keys.map((k) => '/' + k)], (_req, res, next) => {
    res.locals.requestId ??= randomUUID()
    res.set('Cache-Control', 'no-store')
    if (!pool) throw new ContentError(503, 'DEPENDENCY_UNAVAILABLE', 'База данных не настроена.')
    next()
  })
  const read = () => transaction(pool!, (db) => catalogue(db, admin), 'repeatable read')
  router.get('/catalogue', async (_req, res) => {
    res.json(await read())
  })
  for (const key of keys) {
    const path = '/' + key
    const table = tables[key]
    router.get(path, async (req, res) => {
      const f = filter.parse(req.query)
      const data = await read()
      const items = data[key].filter(
        (r) =>
          (!f.categoryId || r.categoryId === f.categoryId) &&
          (!f.specialistId || r.specialistIds?.includes(f.specialistId)) &&
          (!f.branchId || r.branchIds?.includes(f.branchId)) &&
          (!f.q || (r.title + ' ' + (r.medicalCode ?? '')).toLowerCase().includes(f.q.toLowerCase())),
      )
      res.json({ items })
    })
    router.get(path + '/:id', async (req, res) => {
      const item = (await read())[key].find((r) => (!admin && key === 'services' ? r.slug : r.id) === req.params.id)
      if (!item) throw missing()
      if (admin) res.set('ETag', '"' + item.revision + '"')
      res.json(item)
    })
    if (!admin) continue
    const body = json({ limit: '96kb' })
    // A move may change several integer positions, including ties. Commit them together.
    router.patch(path + '/order', body, async (req, res) => {
      const result = await transaction(pool!, async (db) => {
        await saveOrder(db, table, req.body, {
          actor: res.locals.adminSession.mode, telegramId: res.locals.adminSession.telegramId?.toString(),
          requestId: res.locals.requestId,
        })
        return catalogue(db, true)
      })
      res.json(result)
    })
    async function write(req: Request, res: Response) {
      const create = req.method === 'POST',
        remove = req.method === 'DELETE',
        publish = req.method === 'PATCH'
      const id = create ? randomUUID() : z.uuid().toLowerCase().parse(req.params.id)
      const { mode, telegramId } = res.locals.adminSession
      const result = await transaction(pool!, async (db) => {
        let current
        if (!create) {
          if (!req.get('If-Match')) throw new ContentError(428, 'PRECONDITION_REQUIRED', 'Укажите версию записи.')
          current = (await db.query(`SELECT revision FROM ${table} WHERE id=$1 FOR UPDATE`, [id])).rows[0]
          if (!current) throw missing()
          if (req.get('If-Match') !== '"' + current.revision + '"')
            throw new ContentError(412, 'STALE_REVISION', 'Запись уже изменена. Откройте её заново.')
        }
        if (remove) await db.query(`DELETE FROM ${table} WHERE id=$1`, [id])
        else if (publish) {
          const { status } = publication.parse(req.body)
          await db.query(
            `UPDATE ${table} SET status=$2,published_at=CASE WHEN $2='published' THEN now() END WHERE id=$1 AND status<>$2`,
            [id, status],
          )
        } else await save(db, key, id, req.body, create, telegramId?.toString())
        const row = remove ? null : (await catalogue(db, true))[key].find((r) => r.id === id)
        if (current?.revision !== row?.revision)
          await recordChange(db, {
            actor: mode,
            telegramId: telegramId?.toString(),
            requestId: res.locals.requestId,
            action: table + '.' + (create ? 'create' : remove ? 'delete' : publish ? 'status' : 'update'),
            entity: table,
            entityId: id,
            oldRevision: current?.revision,
            newRevision: row?.revision,
            fields: remove ? [] : Object.keys(req.body),
          })
        return row
      })
      if (!result) {
        res.status(204).end()
        return
      }
      if (create) res.status(201).location('/api/admin/v1' + path + '/' + id)
      res.set('ETag', '"' + result.revision + '"').json(result)
    }
    router.post(path, body, write)
    router.put(path + '/:id', body, write)
    router.patch(path + '/:id/status', body, write)
    router.delete(path + '/:id', write)
  }
  router.use((err: NodeJS.ErrnoException, _req: Request, _res: Response, next: import('express').NextFunction) => {
    next(
      err.code === '23514'
        ? new ContentError(
            422,
            'VALIDATION_FAILED',
            err.message === 'category cycle' ? 'Нельзя переместить раздел внутрь себя.' : 'Проверьте данные услуги.',
          )
        : err,
    )
  })
  return router.use(contentErrors)
}
