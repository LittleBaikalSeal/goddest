import type { PoolClient } from 'pg'
import { z } from 'zod'
import { ContentError } from '../../content-errors.js'
import { clip, resolveClip, syncPublication } from '../articles/clips.js'
import { checkPoster } from './video-source.js'

type Owner = 'service' | 'equipment'
const caption = z.string().trim().regex(/^[^\0\p{Cs}]*$/u)
export const pageClips = z.array(clip.safeExtend({
  title: caption.max(500).optional(),
  description: caption.max(2000).optional(),
  published: z.boolean().optional(),
})).max(300).optional()

export const visiblePlacement = `l.published_at<=now() AND x.status='published' AND x.published_at<=now()
  AND (x.vk_video IS NOT NULL OR EXISTS (SELECT FROM media_assets m JOIN media_variants p ON p.asset_id=m.id
    WHERE m.id=x.asset_id AND m.state='ready' AND p.profile='playback' AND p.recipe=1 AND p.mime='video/mp4'))
  AND NOT EXISTS (SELECT FROM specialists t WHERE t.video_id=x.id AND (t.status<>'published' OR NOT t.is_doctor))
  AND NOT EXISTS (SELECT FROM articles a WHERE a.video_id=x.id AND (a.status<>'published' OR a.published_at>now()))`

export function pageVideoFields(owner: Owner, admin: boolean) {
  const parent = owner === 'service' ? 's' : 'e'
  const path = owner === 'service' ? 'services' : 'equipment'
  const match = `l.${owner}_id=${parent}.id`
  if (admin) return `coalesce((SELECT jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
    'kind','video','videoId',l.video_id,'coverId',l.video_cover_id,'title',l.title,'description',l.description,
    'published',l.published_at IS NOT NULL)) ORDER BY l.position,l.video_id)
    FROM ${owner}_videos l WHERE ${match}),'[]') AS clips`
  return `coalesce((SELECT jsonb_agg(jsonb_build_object(
    'id',x.id,'title',coalesce(l.title,CASE WHEN x.equipment_clip THEN ${parent}.title ELSE x.title END),'description',coalesce(l.description,x.description),
    'published',to_char(l.published_at AT TIME ZONE 'Europe/Ulyanovsk','YYYY-MM-DD'),
    'url',coalesce(x.vk_video,'/api/v1/media/videos/'||x.id||'/'||x.asset_id||'/playback/1.mp4'),
    'cover',coalesce('/api/v1/media/${path}/'||${parent}.id||'/'||l.video_cover_id||'/image/1.webp',
      '/api/v1/media/videos/'||x.id||'/'||x.cover_id||'/image/1.webp')) ORDER BY l.position,x.id)
    FROM ${owner}_videos l JOIN videos x ON x.id=l.video_id WHERE ${match} AND ${visiblePlacement}),'[]') AS videos`
}

// The caller holds the page revision lock. Validate posters before removing existing links.
export async function writePageVideos(db: PoolClient, owner: Owner, id: string, title: string, user: string | undefined,
  clips: z.infer<typeof pageClips>, legacyIds?: string[]) {
  if (!clips && !legacyIds) return
  if (clips && legacyIds) throw new ContentError(422,'VALIDATION_FAILED','Передайте один список видео.')
  const relation = `${owner}_videos` as const
  const key = `${owner}_id`
  const previous = await db.query(`SELECT *,published_at::text AS date FROM ${relation} WHERE ${key}=$1`,[id])
  const old = new Map(previous.rows.map(r => [r.video_id as string,r]))
  const next = new Set<string>()
  const rows = []
  const entries: NonNullable<z.infer<typeof pageClips>> = clips ?? legacyIds!.map(videoId => {
    const prior = old.get(videoId)
    return { kind:'video',videoId,coverId:prior?.video_cover_id,title:prior?.title,description:prior?.description }
  })
  for (const entry of entries) {
    await checkPoster(db,entry.coverId,user,relation,id)
    const video = await resolveClip(db,entry,title,null,user,true)
    if (next.has(video)) throw new ContentError(422,'VALIDATION_FAILED','Видео уже добавлено.')
    next.add(video)
    const prior = old.get(video)
    const publish = entry.published ?? !!prior?.date
    const caption = entry.title ?? prior?.title
    const description = entry.description ?? prior?.description
    rows.push([id,video,entry.coverId,rows.length,caption || null,description || null,publish,prior?.date])
  }
  await db.query(`DELETE FROM ${relation} WHERE ${key}=$1`,[id])
  for (const values of rows) {
    await db.query(`INSERT INTO ${relation}(${key},video_id,video_cover_id,position,title,description,published_at)
      VALUES($1,$2,$3,$4,$5,$6,CASE WHEN $7 THEN coalesce($8::timestamptz,now()) END)`,values)
  }
  await syncPublication(db,[...old.keys(),...next])
}
