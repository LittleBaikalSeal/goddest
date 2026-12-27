import { clip, resolveClip } from '../articles/clips.js'
import { checkPoster } from '../media/video-source.js'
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
  clips: z.array(clip).max(300).optional(),
  serviceIds: links, articleIds: links.optional(), videoIds: links.optional(),
})

// Equipment scenes are a fixed set. Do not expose a link to a hidden branch of the catalogue.
async function read(db: PoolClient, admin: boolean, id?: string) {
  return (await db.query(
    `WITH RECURSIVE tree AS (
       SELECT id FROM service_categories WHERE parent_id IS NULL AND ($1 OR status='published')
       UNION ALL SELECT c.id FROM service_categories c JOIN tree p ON p.id=c.parent_id WHERE $1 OR c.status='published'
     )
     SELECT e.id,e.slug,e.title,e.tags,e.effect${admin ? ',e.revision' : ''},
       ARRAY(SELECT a.id FROM equipment_articles l JOIN articles a ON a.id=l.article_id
         WHERE l.equipment_id=e.id AND ($1 OR (a.status='published' AND a.published_at<=now()))
         ORDER BY a.published_at DESC,a.id) AS "articleIds",
       ${admin ? `ARRAY(SELECT video_id FROM equipment_videos WHERE equipment_id=e.id ORDER BY video_id) AS "videoIds",
         coalesce((SELECT jsonb_agg(jsonb_strip_nulls(jsonb_build_object('kind','video','videoId',video_id,
           'coverId',video_cover_id)) ORDER BY video_id) FROM equipment_videos WHERE equipment_id=e.id),'[]') AS clips` :
       `coalesce((SELECT jsonb_agg(jsonb_build_object('id',v.id,'title',v.title,
           'description',v.description,'published',to_char(v.published_at AT TIME ZONE 'Europe/Ulyanovsk','YYYY-MM-DD'),
           'url',coalesce(v.vk_video,'/api/v1/media/videos/'||v.id||'/'||v.asset_id||'/playback/1.mp4'),
           'cover',coalesce('/api/v1/media/equipment/'||e.id||'/'||l.video_cover_id||'/image/1.webp',
             '/api/v1/media/videos/'||v.id||'/'||v.cover_id||'/image/1.webp')) ORDER BY v.position,v.id)
         FROM equipment_videos l JOIN videos v ON v.id=l.video_id
         LEFT JOIN media_assets m ON m.id=v.asset_id AND m.state='ready'
         WHERE l.equipment_id=e.id AND v.status='published' AND v.published_at<=now()
           AND (v.vk_video IS NOT NULL OR EXISTS (SELECT FROM media_variants WHERE asset_id=m.id AND profile='playback' AND recipe=1))
           AND NOT EXISTS (SELECT FROM specialists s WHERE s.video_id=v.id AND (s.status<>'published' OR NOT s.is_doctor))
           AND NOT EXISTS (SELECT FROM articles a WHERE a.video_id=v.id AND (a.status<>'published' OR a.published_at>now()))),
         '[]') AS videos`},
       coalesce((SELECT jsonb_agg(jsonb_build_object('id',s.id,'slug',s.slug,'title',s.title) ORDER BY s.position,s.title,s.id)
         FROM equipment_services es JOIN services s ON s.id=es.service_id
         WHERE es.equipment_id=e.id AND ($1 OR (s.status='published' AND s.category_id IN (SELECT id FROM tree)))),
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
      if (clips) {
        if (videoIds) throw new ContentError(422,'VALIDATION_FAILED','Передайте один список видео.')
        const next = new Map<string,string | null>()
        for (const entry of clips) {
          await checkPoster(db,entry.coverId,telegramId?.toString(),'equipment_videos',id)
          const videoId = await resolveClip(db,entry,current.title,null,telegramId?.toString(),true)
          if (next.has(videoId)) throw new ContentError(422,'VALIDATION_FAILED','Видео уже добавлено.')
          next.set(videoId,entry.coverId ?? null)
        }
        const previous = await db.query('DELETE FROM equipment_videos WHERE equipment_id=$1 RETURNING video_id',[id])
        await db.query(`INSERT INTO equipment_videos(equipment_id,video_id,video_cover_id)
          SELECT $1,* FROM unnest($2::uuid[],$3::uuid[])`,[id,[...next.keys()],[...next.values()]])
        await db.query(`UPDATE videos SET status='published',published_at=now()
          WHERE equipment_clip AND id=ANY($1::uuid[]) AND status='draft'`,[[...next.keys()]])
        await db.query(`UPDATE videos SET status='draft',published_at=NULL WHERE equipment_clip AND id=ANY($1::uuid[])
          AND NOT EXISTS (SELECT FROM equipment_videos WHERE video_id=videos.id)
          AND NOT EXISTS (SELECT FROM article_blocks WHERE video_id=videos.id)`,[previous.rows.map(r=>r.video_id)])
      }
      for (const [table, column, ids] of [
        ['services', 'service_id', serviceIds], ['articles', 'article_id', articleIds], ['videos', 'video_id', videoIds],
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
