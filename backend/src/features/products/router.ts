import { randomUUID } from 'node:crypto'
import { Router, json, type Request, type Response } from 'express'
import type { Pool, PoolClient } from 'pg'
import { z } from 'zod'
import { ContentError, contentErrors } from '../../content-errors.js'
import { auditState, recordChange } from '../../db/audit.js'
import { saveOrder } from '../../db/order.js'
import { transaction } from '../../db/pool.js'

const product = z.strictObject({
  title: z.string().trim().min(1).max(250).regex(/^[^\p{Cc}\p{Cs}]+$/u),
  amount: z.int().nonnegative().nullable(),
  url: z.string().trim().max(2048).regex(/^[^\p{Cc}\p{Cs}]+$/u).regex(/^https?:\/\//).pipe(z.url()).refine(value => {
    const url = new URL(value)
    return !url.username && !url.password
  }).nullable(),
  imageId: z.uuid(),
  position: z.int().min(0).max(99999),
})
const publication = z.strictObject({ status: z.enum(['published', 'hidden']) })

async function read(db: Pool | PoolClient, admin: boolean, id?: string) {
  const { rows } = await db.query(`SELECT id, title, amount::float8 AS amount, url,
    ${admin ? 'position,status,revision,image_id AS "imageId"' :
    "'/api/v1/media/products/'||id||'/'||image_id||'/image/1.webp' AS image"}
    FROM products WHERE ($1 OR status='published') AND ($2::uuid IS NULL OR id=$2)
    ORDER BY position,created_at,id`, [admin, id])
  return rows
}

function actor(res: Response) {
  const { mode, telegramId } = res.locals.adminSession
  return { actor: mode, telegramId: telegramId?.toString(), requestId: res.locals.requestId }
}

export function productsRouter(pool: Pool | undefined, admin: boolean) {
  const router = Router()
  router.use((_req, res, next) => {
    res.locals.requestId ??= randomUUID()
    res.set('Cache-Control', 'no-store')
    if (!pool) throw new ContentError(503, 'DEPENDENCY_UNAVAILABLE', 'База данных недоступна.')
    next()
  })
  router.get('/', async (_req, res) => {
    res.json({ items: await read(pool!, admin) })
  })
  if (!admin) return router.use(contentErrors)

  router.use(json({ limit: '128kb' }))
  router.patch('/order', async (req, res) => {
    res.json(await transaction(pool!, async db => {
      await saveOrder(db, 'products', req.body, actor(res))
      return { items: await read(db, true) }
    }))
  })

  async function write(req: Request, res: Response) {
    const create = req.method === 'POST'
    const publish = req.method === 'PATCH'
    const id = create ? randomUUID() : z.uuid().parse(req.params.id)
    const user = actor(res)
    const row = await transaction(pool!, async db => {
      let current
      if (!create) {
        if (!req.get('If-Match')) throw new ContentError(428, 'PRECONDITION_REQUIRED', 'Укажите версию записи.')
        current = (await db.query('SELECT revision,image_id FROM products WHERE id=$1 FOR UPDATE', [id])).rows[0]
        if (!current) throw new ContentError(404, 'NOT_FOUND', 'Товар не найден.')
        if (req.get('If-Match') !== '"' + current.revision + '"')
          throw new ContentError(412, 'STALE_REVISION', 'Товар уже изменён. Откройте его заново.')
      }
      const before = create ? undefined : await auditState(db,'product',id)
      if (publish) {
        const { status } = publication.parse(req.body)
        await db.query('UPDATE products SET status=$2 WHERE id=$1 AND status<>$2', [id, status])
      } else {
        const data = product.parse(req.body)
        const media = await db.query(`SELECT FROM media_assets a JOIN media_variants v ON a.id=v.asset_id
          WHERE a.id=$1 AND a.state='ready' AND a.kind='image' AND v.profile='image' AND v.recipe=1
          AND v.mime='image/webp' AND (a.uploader_id IS NOT DISTINCT FROM $2 OR a.id=$3) FOR UPDATE OF a`,
        [data.imageId, user.telegramId, current?.image_id])
        if (!media.rowCount) throw new ContentError(422, 'INVALID_MEDIA', 'Загрузите фотографию товара.')
        await db.query(create
          ? 'INSERT INTO products(id,title,amount,url,image_id,position) VALUES ($1,$2,$3,$4,$5,$6)'
          : 'UPDATE products SET title=$2,amount=$3,url=$4,image_id=$5,position=$6 WHERE id=$1',
        [id, data.title, data.amount, data.url, data.imageId, data.position])
      }
      const [saved] = await read(db, true, id)
      if (saved.revision !== current?.revision) await recordChange(db, { before,
        ...user, action: 'product.' + (create ? 'create' : publish ? 'status' : 'update'),
        entity: 'product', entityId: id, oldRevision: current?.revision, newRevision: saved.revision,
        fields: Object.keys(req.body),
      })
      return saved
    })
    if (create) res.status(201)
    res.set('ETag', '"' + row.revision + '"').json(row)
  }
  router.post('/', write)
  router.put('/:id', write)
  router.patch('/:id/status', write)
  return router.use(contentErrors)
}
