import { releaseVideo } from '../media/release-video.js'
import { linkedClips, syncClips } from './clips.js'
import { randomUUID } from 'node:crypto'
import { json, Router, type Request, type Response } from 'express'
import type { Pool } from 'pg'
import { z } from 'zod'
import { ContentError, contentErrors } from '../../content-errors.js'
import { auditState, recordChange } from '../../db/audit.js'
import { transaction } from '../../db/pool.js'
import { filter, listArticles, readArticle, requireImage, saveArticle } from './store.js'

const missing = () => new ContentError(404, 'NOT_FOUND', 'Публикация не найдена.')
const publication = z.strictObject({ status: z.enum(['draft', 'published', 'hidden']) })

export function articlesRouter(pool: Pool | undefined, admin: boolean) {
  const router = Router()
  router.use((_req, res, next) => {
    res.locals.requestId ??= randomUUID()
    res.set('Cache-Control', 'no-store')
    if (!pool) throw new ContentError(503, 'DEPENDENCY_UNAVAILABLE', 'База данных недоступна.')
    next()
  })
  router.get('/', async (req, res) => {
    res.json(await listArticles(pool!, admin, filter.parse(req.query)))
  })
  router.get('/:key', async (req, res) => {
    const item = await transaction(pool!, db => readArticle(db, admin, req.params.key), 'repeatable read')
    if (!item) throw missing()
    if (admin) res.set('ETag', '"' + item.revision + '"')
    res.json(item)
  })
  if (!admin) return router.use(contentErrors)

  router.use(json({ limit: '512kb' }))
  async function write(req: Request, res: Response) {
    const { mode, telegramId } = res.locals.adminSession
    const actor = { actor: mode, telegramId: telegramId?.toString(), requestId: res.locals.requestId }
    const create = req.method === 'POST'
    const remove = req.method === 'DELETE'
    const id = create ? randomUUID() : z.uuid().parse(req.params.id)
    const result = await transaction(pool!, async db => {
      let current
      if (!create) {
        if (!req.get('If-Match')) throw new ContentError(428, 'PRECONDITION_REQUIRED', 'Укажите версию публикации.')
        current = (await db.query('SELECT revision,status,image_id,video_id,pinned FROM articles WHERE id=$1 FOR UPDATE', [id])).rows[0]
        if (!current) throw missing()
        if (req.get('If-Match') !== '"' + current.revision + '"')
          throw new ContentError(412, 'STALE_REVISION', 'Публикация уже изменена. Откройте её заново.')
      }
      const before = create ? undefined : await auditState(db,'articles',id)
      const status = req.method === 'PATCH' ? publication.parse(req.body).status : current?.status
      const pinned = req.method === 'PATCH' ? current.pinned : req.body?.pinned
      if (!remove && pinned && status === 'published') {
        const { rows } = await db.query("SELECT id,revision FROM articles WHERE pinned AND status='published' AND id<>$1 FOR UPDATE",[id])
        for (const old of rows) {
          const unpinned = await auditState(db,'articles',old.id)
          const updated = await db.query('UPDATE articles SET pinned=false WHERE id=$1 RETURNING revision',[old.id])
          await recordChange(db, { before:unpinned, ...actor, action:'articles.unpin', entity:'articles', entityId:old.id,
            oldRevision:old.revision,newRevision:updated.rows[0].revision,fields:['pinned'] })
        }
      }
      const previous = create ? [] : await linkedClips(db,id)
      if (remove) {
        await db.query('DELETE FROM articles WHERE id=$1', [id])
        if (current.video_id === id) await releaseVideo(db,id)
      } else if (req.method === 'PATCH') {
        if (status === 'published') requireImage(current.image_id)
        await db.query('UPDATE articles SET status=$2 WHERE id=$1 AND status<>$2',[id,status])
        if (current.video_id === id) await db.query('UPDATE videos SET status=$2 WHERE id=$1',[id,status])
      } else {
        await saveArticle(db, id, req.body, current, actor.telegramId)
      }
      await syncClips(db,id,previous)
      const row = remove ? null : await readArticle(db, true, id)
      if (current?.revision !== row?.revision) await recordChange(db, { before,
        ...actor, action: 'articles.' + (create ? 'create' : remove ? 'delete' : req.method === 'PATCH' ? 'status' : 'update'),
        entity: 'articles', entityId: id, oldRevision: current?.revision, newRevision: row?.revision,
        fields: remove ? [] : Object.keys(req.body),
      })
      return row
    })
    if (!result) return res.status(204).end()
    if (create) res.status(201).location('/api/admin/v1/articles/' + id)
    res.set('ETag', '"' + result.revision + '"').json(result)
  }
  router.post('/', write)
  router.put('/:id', write)
  router.patch('/:id/status', write)
  router.delete('/:id', write)
  return router.use(contentErrors)
}
