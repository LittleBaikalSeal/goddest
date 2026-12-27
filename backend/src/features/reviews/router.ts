import { randomUUID } from 'node:crypto'
import { Router, json, type Request, type Response } from 'express'
import type { Pool } from 'pg'
import { z } from 'zod'
import { ContentError, contentErrors } from '../../content-errors.js'
import { auditState, recordChange } from '../../db/audit.js'
import { transaction } from '../../db/pool.js'
import { fields, links, readReviews, saveLinks, saveManualReview } from './store.js'
import { reviewLimits } from './media.js'
import { importSource } from './importer.js'
import { listSources, saveSource } from './sources.js'

const createFields = fields.safeExtend({ id: z.uuidv4().optional() })
const missing = () => new ContentError(404,'NOT_FOUND','Отзыв не найден.')
export function reviewsRouter(pool: Pool | undefined, admin: boolean) {
  const router = Router()
  router.use((_req, res, next) => {
    res.locals.requestId ??= randomUUID()
    res.set('Cache-Control','no-store')
    if (!pool) throw new ContentError(503,'DEPENDENCY_UNAVAILABLE','База данных недоступна.')
    next()
  })
  router.get('/', async (_req, res) => {
    res.json({ items: await transaction(pool!, db => readReviews(db,admin)) })
  })
  if (!admin) return router.use(contentErrors)

  router.use(json({ limit: '160kb' }))
  router.get('/config', (_req, res) => res.json(reviewLimits))
  function sourceActor(res: Response) {
    const {mode,telegramId} = res.locals.adminSession
    return {actor:mode,telegramId:telegramId?.toString(),requestId:res.locals.requestId}
  }
  router.get('/sources', async (_req, res) => res.json(await listSources(pool!)))
  router.post('/sources', async (req, res) => {
    const { branchId,url } = z.strictObject({ branchId:z.uuid(),url:z.string() }).parse(req.body)
    res.status(201).json(await saveSource(pool!,branchId,url,sourceActor(res)))
  })
  router.patch('/sources/:id', async (req, res) => {
    const id = z.uuid().parse(req.params.id)
    const enabled = z.boolean().parse(req.body?.enabled)
    await transaction(pool!,async db=>{
      const {rows:[current]} = await db.query('SELECT revision,enabled FROM review_sources WHERE id=$1 FOR UPDATE',[id])
      if (!current) throw new ContentError(404,'NOT_FOUND','Источник не найден.')
      const before = await auditState(db,'review_sources',id)
      const {rows:[row]} = await db.query('UPDATE review_sources SET enabled=$2 WHERE id=$1 RETURNING revision',[id,enabled])
      if (current.enabled!==enabled) await recordChange(db,{...sourceActor(res),before,entity:'review_sources',
        entityId:id,action:'review_sources.update',fields:['enabled'],oldRevision:current.revision,newRevision:row.revision})
    })
    res.json((await listSources(pool!)).find(s => s.id === id))
  })
  router.post('/sources/:id/import', async (req,res) => res.json(await importSource(pool!,z.uuid().parse(req.params.id),sourceActor(res))))

  async function write(req: Request,res: Response) {
    const pin = req.route.path === '/:id/pin'
    const create = req.method === 'POST'
    const id = create ? z.uuidv4().optional().parse(req.body?.id) ?? randomUUID() : z.uuid().parse(req.params.id)
    const { mode, telegramId } = res.locals.adminSession
    const actor = { actor: mode, telegramId: telegramId?.toString(), requestId: res.locals.requestId }
    const result = await transaction(pool!, async db => {
      const current = create ? undefined : (await db.query(
        'SELECT revision,source_id,status,demo_key,rating,clinic_key FROM reviews WHERE id=$1 AND deleted_at IS NULL FOR UPDATE',[id])).rows[0]
      if (!create) {
        if (!current) throw missing()
        if (!req.get('If-Match')) throw new ContentError(428,'PRECONDITION_REQUIRED','Укажите версию отзыва.')
        if (req.get('If-Match') !== '"' + current.revision + '"')
          throw new ContentError(412,'STALE_REVISION','Отзыв изменился. Обновите список.')
      }
      const before = create ? undefined : await auditState(db,'reviews',id)
      const audit = { before, ...actor, entity:'reviews',entityId:id,oldRevision:current?.revision }
      if (req.method === 'DELETE') {
        if (current.source_id) {
          await saveLinks(db,id,{serviceIds:[],specialistIds:[]})
          await db.query('DELETE FROM review_media WHERE review_id=$1',[id])
          await db.query(`UPDATE reviews SET status='hidden',deleted_at=now(),pin_position=NULL,published_at=NULL,
            body='',author=NULL,rating=NULL,avatar_id=NULL,reviewed_at=NULL,date_label=NULL WHERE id=$1`,[id])
        } else await db.query('DELETE FROM reviews WHERE id=$1',[id])
        await recordChange(db,{ ...audit,action:'reviews.delete',fields:[] })
        return null
      }
      if (pin) {
        const { pinPosition } = z.strictObject({ pinPosition: z.int().min(1).max(3).nullable() }).parse(req.body)
        if (current.status !== 'published') throw new ContentError(409,'NOT_PUBLISHED','Сначала опубликуйте отзыв.')
        try {
          await db.query('UPDATE reviews SET pin_position=$2 WHERE id=$1',[id,pinPosition])
        } catch (error) {
          if ((error as { code?: string }).code === '23505')
            throw new ContentError(409,'PIN_OCCUPIED','Место уже занято. Обновите список отзывов.')
          throw error
        }
      } else if (req.method === 'PATCH') {
        const { status } = z.strictObject({status:z.enum(['pending','published','rejected','hidden'])}).parse(req.body)
        if (status === "published" && current.rating === null)
          throw new ContentError(422, "VALIDATION_FAILED", "Перед публикацией подтвердите оценку в редакторе.")
        await db.query(`UPDATE reviews SET status=$2,moderated_at=now(),
          pin_position=CASE WHEN $2='published' THEN pin_position END,
          published_at=CASE WHEN $2='published' THEN coalesce(published_at,now()) END WHERE id=$1 AND status<>$2`,[id,status])
      } else if (current?.source_id) {
        await saveLinks(db,id,links.parse(req.body))
      } else {
        const data = (create ? createFields : fields).parse(req.body)
        if (current?.clinic_key && data.source !== "manual")
          throw new ContentError(422, "VALIDATION_FAILED", "Отзыв со старого сайта нельзя приписать другой площадке.")
        if (current?.demo_key && (data.specialistIds.length || data.serviceIds.length !== 1 || data.source !== 'manual'))
          throw new ContentError(422,'VALIDATION_FAILED','Тестовый отзыв должен относиться к одной услуге без специалиста и внешнего источника.')
        await saveManualReview(db,id,data,create,actor.telegramId)
      }
      const [saved] = await readReviews(db,true,id)
      await recordChange(db,{ ...audit,action:pin ? 'reviews.pin' : create ? 'reviews.create' : req.method === 'PATCH' ? 'reviews.status' : 'reviews.update',
        newRevision:saved.revision,fields:Object.keys(req.body) })
      return saved
    })
    if (!result) return res.status(204).end()
    if (create) res.status(201)
    res.set('ETag','"' + result.revision + '"').json(result)
  }
  router.post('/',write)
  router.put('/:id',write)
  router.patch('/:id/status',write)
  router.patch('/:id/pin',write)
  router.delete('/:id',write)
  return router.use(contentErrors)
}
