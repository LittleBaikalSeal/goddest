import { syncPublication } from '../articles/clips.js'
import { saveOrder } from '../../db/order.js'
import { randomUUID } from 'node:crypto'
import { Router, json, type Request, type Response } from 'express'
import type { Pool, PoolClient } from 'pg'
import { z } from 'zod'
import { ContentError, contentErrors } from '../../content-errors.js'
import { transaction } from '../../db/pool.js'
import { auditState, recordChange } from '../../db/audit.js'
import { readPrices } from '../prices/read.js'
import { servicePrice } from '../prices/selection.js'
import { checkPriceDeletion, priceTables, savePrice, selectionFields } from '../prices/write.js'
import { catalogue, save, selectionBySlug, tables, type Resource } from './store.js'

const missing = () => new ContentError(404, 'NOT_FOUND', 'Запись не найдена.')
const publication = z.strictObject({ status: z.enum(['draft', 'published', 'hidden']) })
const filter = z.strictObject({
  specialistId: z.uuid().optional(),
  branchId: z.uuid().optional(),
  q: z.string().trim().max(120).optional(),
})
const resources = { ...tables, ...priceTables }
type Key = keyof typeof resources
const keys = Object.keys(resources) as Key[]
const isServiceResource = (key: Key): key is Resource => key in tables

async function adminRows(db: PoolClient, key: Key) {
  if (isServiceResource(key)) return (await catalogue(db, true))[key]
  const prices = await readPrices(db, true)
  return key === 'price-items' ? prices.items : prices.categories
}

function actor(res: Response) {
  const { mode, telegramId } = res.locals.adminSession
  return { actor: mode, telegramId: telegramId?.toString(), requestId: res.locals.requestId }
}

export function catalogueRouter(pool: Pool | undefined, admin: boolean) {
  const router = Router()
  router.use(['/catalogue', '/prices', '/showcases', ...keys.map(k => '/' + k)], (_req, res, next) => {
    res.locals.requestId ??= randomUUID()
    res.set('Cache-Control', 'no-store')
    if (!pool) throw new ContentError(503, 'DEPENDENCY_UNAVAILABLE', 'База данных не настроена.')
    next()
  })
  const read = () => transaction(pool!, db => catalogue(db, admin), 'repeatable read')
  const prices = () => transaction(pool!, db => readPrices(db, admin), 'repeatable read')
  router.get('/catalogue', async (_req, res) => {
    res.json(await read())
  })
  router.get('/prices', async (_req, res) => {
    res.json(await prices())
  })
  router.get('/price-items', async (_req, res) => {
    res.json({ items: (await prices()).items })
  })
  router.get('/price-categories', async (_req, res) => {
    res.json({ items: (await prices()).categories })
  })
  router.get('/showcases', async (_req, res) => {
    const { services } = await read()
    const ordered = (key: 'homePosition' | 'cataloguePosition' | 'menuPosition') =>
      services.filter(s => s[key] !== null && (key !== 'homePosition' || (admin ? s.cardImageId : s.cardImage)))
        .sort((a, b) => a[key] - b[key] || a.id.localeCompare(b.id))
    res.json({ home: ordered('homePosition'), catalogue: ordered('cataloguePosition'), menu: ordered('menuPosition') })
  })
  if (!admin) router.get('/services/:slug/prices', async (req, res) => {
    const result = await transaction(pool!, async db => {
      const selection = await selectionBySlug(db, req.params.slug)
      if (!selection) throw missing()
      return readPrices(db, false, selection)
    }, 'repeatable read')
    res.json(result)
  })

  for (const key of Object.keys(tables) as Resource[]) {
    const path = '/' + key
    router.get(path, async (req, res) => {
      const f = filter.parse(req.query)
      const data = await read()
      const items = data[key].filter(
        r =>
          (!f.specialistId || r.specialistIds?.includes(f.specialistId)) &&
          (!f.branchId || r.branchIds?.includes(f.branchId)) &&
          (!f.q || (r.title + ' ' + (r.medicalCode ?? '')).toLowerCase().includes(f.q.toLowerCase())),
      )
      res.json({ items })
    })
    if (!admin) router.get(path + '/:id', async (req, res) => {
      const item = (await read())[key].find(r => r.slug === req.params.id)
      if (!item) throw missing()
      res.json(item)
    })
  }

  if (admin) {
    const body = json({ limit: '256kb' })
    router.post('/prices/preview', body, async (req, res) => {
      const selection = selectionFields.parse(req.body)
      const { items } = await transaction(pool!, db => readPrices(db, false, selection), 'repeatable read')
      res.json({ items, ...servicePrice(items, selection.showPrice) })
    })
    for (const key of keys) {
      const path = '/' + key
      router.get(path + '/:id', async (req, res) => {
        const item = await transaction(pool!, async db =>
          (await adminRows(db, key)).find(r => r.id === req.params.id), 'repeatable read')
        if (!item) throw missing()
        res.set('ETag', '"' + item.revision + '"').json(item)
      })
      router.patch(path + '/order', body, async (req, res) => {
        const result = await transaction(pool!, async db => {
          await saveOrder(db, resources[key], req.body, actor(res))
          return isServiceResource(key) ? catalogue(db, true) : readPrices(db, true)
        })
        res.json(result)
      })
      const write = writeResource(pool!, key)
      router.post(path, body, write)
      router.put(path + '/:id', body, write)
      router.patch(path + '/:id/status', body, write)
      router.delete(path + '/:id', write)
    }
  }
  router.use((err: NodeJS.ErrnoException, req: Request, _res: Response, next: import('express').NextFunction) => {
    if (err.code !== '23514') return next(err)
    const message = err.message === 'category cycle' ? 'Нельзя переместить раздел внутрь себя.'
      : req.path.startsWith('/price-') ? 'Проверьте категорию и варианты цены. Для публикации нужна категория.'
      : 'Проверьте данные услуги.'
    next(new ContentError(422, 'VALIDATION_FAILED', message))
  })
  return router.use(contentErrors)
}

function writeResource(pool: Pool, key: Key) {
  const table = resources[key]
  return async (req: Request, res: Response) => {
    const create = req.method === 'POST'
    const remove = req.method === 'DELETE'
    const publish = req.method === 'PATCH'
    const id = create ? randomUUID() : z.uuid().toLowerCase().parse(req.params.id)
    const user = actor(res)
    const result = await transaction(pool, async db => {
      let current
      if (!create) {
        if (!req.get('If-Match')) throw new ContentError(428, 'PRECONDITION_REQUIRED', 'Укажите версию записи.')
        current = (await db.query(`SELECT revision${key === 'services' ? ',slug' : ''} FROM ${table} WHERE id=$1 FOR UPDATE`, [id])).rows[0]
        if (!current) throw missing()
        if (req.get('If-Match') !== '"' + current.revision + '"')
          throw new ContentError(412, 'STALE_REVISION', 'Запись уже изменена. Откройте её заново.')
      }
      const before = create ? undefined : await auditState(db,table,id)
      const videos = key === 'services' && (remove || publish)
        ? (await db.query('SELECT video_id FROM service_videos WHERE service_id=$1',[id])).rows : []
      if (remove) {
        if (key === 'price-items') await checkPriceDeletion(db, id)
        await db.query(`DELETE FROM ${table} WHERE id=$1`, [id])
      } else if (publish) {
        const { status } = publication.parse(req.body)
        await db.query(
          `UPDATE ${table} SET status=$2,published_at=CASE WHEN $2='published' THEN now() END WHERE id=$1 AND status<>$2`,
          [id, status],
        )
      } else if (isServiceResource(key)) {
        await save(db, key, id, req.body, create, user.telegramId, current?.slug)
      } else {
        await savePrice(db, key, id, req.body, create, user.telegramId)
      }
      await syncPublication(db,videos.map(v => v.video_id))
      const row = remove ? null : (await adminRows(db, key)).find(r => r.id === id)
      if (current?.revision !== row?.revision)
        await recordChange(db, { before,
          ...user,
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
    if (create) res.status(201).location('/api/admin/v1/' + key + '/' + id)
    res.set('ETag', '"' + result.revision + '"').json(result)
  }
}
