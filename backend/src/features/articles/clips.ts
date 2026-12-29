import { finishVideoUpload } from '../media/video-jobs.js'
import type { PoolClient } from 'pg'
import { z } from 'zod'
import { vkSource } from '../media/video-source.js'
import { ContentError } from '../../content-errors.js'

export const clip = z.strictObject({
  kind: z.literal('video'),
  videoId: z.uuid().optional(),
  assetId: z.uuid().optional(),
  vk: vkSource.optional(),
  coverId: z.uuid().nullish(),
}).refine(value => [value.videoId, value.assetId, value.vk].filter(Boolean).length === 1)

export async function resolveClip(db: PoolClient, input: z.infer<typeof clip>, title: string, cover: string | null, user?: string, page = false) {
  if (input.videoId) {
    const found = await db.query('SELECT FROM videos WHERE id=$1 FOR UPDATE', [input.videoId])
    if (!found.rowCount) throw new ContentError(422,'VALIDATION_FAILED','Выбранное видео больше не существует.')
    return input.videoId.toLowerCase()
  }
  if (input.assetId) {
    const ready = await db.query(`SELECT FROM media_assets m JOIN media_variants x ON m.id=x.asset_id
      WHERE m.id=$1 AND m.uploader_id IS NOT DISTINCT FROM $2 AND m.state='ready'
        AND x.profile='playback' AND x.mime='video/mp4' AND x.recipe=1 FOR UPDATE OF m`,[input.assetId,user])
    if (!ready.rowCount) throw new ContentError(422,'VALIDATION_FAILED','Проверьте доступ и готовность видео.')
  }
  await finishVideoUpload(db,input.assetId)
  if (page) {
    // equipment_clip identifies library entries created by either page editor.
    await db.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',[input.assetId ?? input.vk])
    const existing = await db.query(`SELECT id FROM videos WHERE equipment_clip AND
      (asset_id=$1 OR vk_video=$2) ORDER BY id LIMIT 1 FOR UPDATE`,[input.assetId,input.vk])
    if (existing.rowCount) return existing.rows[0].id as string
  }
  const { rows } = await db.query(`INSERT INTO videos(title,asset_id,vk_video,cover_id,article_clip,equipment_clip,status,published_at)
    VALUES($1,$2,$3,$4,NOT $5,$5,'draft',NULL) RETURNING id`,[title,input.assetId,input.vk,cover,page])
  return rows[0].id as string
}

export async function linkedClips(db: PoolClient, article: string): Promise<string[]> {
  const { rows } = await db.query(`SELECT id FROM videos WHERE (article_clip OR equipment_clip) AND id IN (
    SELECT video_id FROM article_blocks WHERE article_id=$1) ORDER BY id FOR UPDATE`, [article])
  return rows.map(row => row.id)
}

// Lock shared clips before calculating the earliest publication. Never change
// the status of an independently managed library video or delete its source.
export async function syncClips(db: PoolClient, article: string, previous: string[]) {
  const ids = [...new Set([...previous, ...await linkedClips(db, article)])]
  await syncPublication(db,ids)
}

export async function syncPublication(db: PoolClient, ids: string[]) {
  if (!ids.length) return
  await db.query('SELECT id FROM videos WHERE id=ANY($1::uuid[]) ORDER BY id FOR UPDATE',[ids])
  await db.query(`WITH dates AS (
    SELECT video_id,min(published_at) AS first_date FROM (
      SELECT b.video_id,a.published_at FROM article_blocks b JOIN articles a ON a.id=b.article_id WHERE a.status='published'
      UNION ALL SELECT video_id,published_at FROM equipment_videos
      UNION ALL SELECT l.video_id,l.published_at FROM service_videos l JOIN services s ON s.id=l.service_id
        WHERE s.status='published'
    ) placements WHERE video_id=ANY($1::uuid[]) GROUP BY video_id
  )
  UPDATE videos v SET status=CASE WHEN d.first_date IS NULL THEN 'draft' ELSE 'published' END,
    published_at=d.first_date
  FROM unnest($1::uuid[]) ids(id) LEFT JOIN dates d ON d.video_id=ids.id
  WHERE v.id=ids.id AND (v.article_clip OR v.equipment_clip) AND v.status<>'hidden'
    AND (v.published_at IS DISTINCT FROM d.first_date OR (v.status='published')<>(d.first_date IS NOT NULL))`, [ids])
}
