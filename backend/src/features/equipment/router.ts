import { pageClips, pageVideoFields, writePageVideos } from '../media/page-videos.js'
import { randomUUID } from 'node:crypto'
import { Router, json } from 'express'
import type { Pool, PoolClient } from 'pg'
import { z } from 'zod'
import { ContentError, contentErrors } from '../../content-errors.js'
import { auditState, recordChange } from '../../db/audit.js'
import { transaction } from '../../db/pool.js'

const text = z.string().trim().regex(/^[^\0\p{Cs}]*$/u)
const unique = (values: string[]) => new Set(values).size === values.length
const links = z.array(z.uuid().toLowerCase()).max(300).refine(unique)
const fields = z.strictObject({
  tags: z.array(text.min(1).max(26)).max(3).refine(unique),
  effect: text.max(280),
  clips: pageClips,
  serviceIds: links, articleIds: links.optional(), videoIds: links.optional(),
})

// Equipment scenes are a fixed set. Do not expose a link to a hidden branch of the catalogue.
async function read(db: PoolClient, admin: boolean, id?: string) {
  return (await db.query(
    `SELECT e.id,e.slug,e.title,e.tags,e.effect${admin ? ',e.revision' : ''},
       ARRAY(SELECT a.id FROM equipment_articles l JOIN articles a ON a.id=l.article_id
         WHERE l.equipment_id=e.id AND ($1 OR (a.status='published' AND a.published_at<=now()))
         ORDER BY a.published_at DESC,a.id) AS "articleIds",
       ${admin ? 'ARRAY(SELECT video_id FROM equipment_videos WHERE equipment_id=e.id ORDER BY video_id) AS "videoIds",' : ''}
       ${pageVideoFields('equipment',admin)},
       coalesce((SELECT jsonb_agg(jsonb_build_object('id',s.id,'slug',s.slug,'title',s.title) ORDER BY s.position,s.title,s.id)
         FROM equipment_services es JOIN services s ON s.id=es.service_id
         WHERE es.equipment_id=e.id AND ($1 OR s.status='published')),
         '[]') AS services
     FROM equipment e WHERE $2::uuid IS NULL OR e.id=$2 ORDER BY e.position`,
    [admin, id],
  )).rows
}

export function equipmentRouter(pool: Pool | undefined, admin: boolean) {
  const router = Router()
  router.use((_req, res, next) => {
    res.locals.requestId ??= randomUUID()
    res.set('Cache-Control', 'no-store')
    if (!pool) throw new ContentError(503, 'DEPENDENCY_UNAVAILABLE', 'База данных не настроена.')
    next()
  })
  router.get('/', async (_req, res) => {
    res.json({ items: await transaction(pool!, (db) => read(db, admin)) })
  })
  if (admin) router.get('/videos', async (_req, res) => {
    res.json({ items: (await pool!.query('SELECT id,title,status,cover_id AS "coverId",asset_id AS "assetId",vk_video AS vk FROM videos ORDER BY title,id')).rows })
  })
  if (admin) router.put('/:id', json({ limit: '256kb' }), async (req, res) => {
    const id = z.uuid().parse(req.params.id)
    const version = req.get('If-Match')
    if (!version) throw new ContentError(428, 'PRECONDITION_REQUIRED', 'Укажите версию записи.')
    const { tags, effect, serviceIds, articleIds, videoIds, clips } = fields.parse(req.body)
    const { mode, telegramId } = res.locals.adminSession
    const saved = await transaction(pool!, async (db) => {
      const current = (await db.query('SELECT revision,title FROM equipment WHERE id=$1 FOR UPDATE', [id])).rows[0]
      if (!current) throw new ContentError(404, 'NOT_FOUND', 'Аппарат не найден.')
      if (version !== '"' + current.revision + '"')
        throw new ContentError(412, 'STALE_REVISION', 'Запись уже изменена. Откройте её заново.')
      const before = await auditState(db,'equipment',id)
      await db.query('UPDATE equipment SET tags=$2,effect=$3 WHERE id=$1', [id, tags, effect])
      await writePageVideos(db,'equipment',id,current.title,telegramId?.toString(),clips,videoIds)
      for (const [table, column, ids] of [
        ['services', 'service_id', serviceIds], ['articles', 'article_id', articleIds],
      ] as const) {
        if (!ids) continue // Retain links omitted by older editors.
        const found = await db.query(`SELECT id FROM ${table} WHERE id=ANY($1::uuid[]) FOR KEY SHARE`, [ids])
        if (found.rowCount !== ids.length)
          throw new ContentError(422, 'VALIDATION_FAILED', 'Проверьте выбранные услуги, статьи и видеоролики.')
        await db.query(`DELETE FROM equipment_${table} WHERE equipment_id=$1 AND NOT ${column}=ANY($2::uuid[])`, [id, ids])
        await db.query(`INSERT INTO equipment_${table}(equipment_id,${column}) SELECT $1,unnest($2::uuid[])
          ON CONFLICT DO NOTHING`, [id, ids])
      }
      const [row] = await read(db, true, id)
      await recordChange(db, { before,
        actor: mode, telegramId: telegramId?.toString(), requestId: res.locals.requestId,
        action: 'equipment.update', entity: 'equipment', entityId: id,
        oldRevision: current.revision, newRevision: row.revision, fields: Object.keys(req.body),
      })
      return row
    })
    res.set('ETag', '"' + saved.revision + '"').json(saved)
  })
  return router.use(contentErrors)
}
