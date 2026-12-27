import { finishVideoUpload } from '../media/video-jobs.js'
import { releaseVideo } from '../media/release-video.js'
import type { Pool, PoolClient } from 'pg'
import { checkPoster, vkSource } from '../media/video-source.js'
import { z } from 'zod'
import { ContentError } from '../../content-errors.js'

const text = z.string().trim().min(1).max(200).regex(/^[^\0\p{Cs}]*$/u)
const position = z.int().min(0).max(99999)
const ids = z.array(z.uuid().toLowerCase()).refine(values => new Set(values).size === values.length)
export const tag = z.strictObject({ title: text, position: position.default(0) })
export const status = z.enum(['draft','published','hidden'])
const offset = z.number().min(-100).max(100)
const placement = z.strictObject({ x: offset, y: offset, scale: z.int().min(50).max(200) }).optional()
export const person = z.strictObject({
  surname: text, given: text, description: z.string().trim().max(10000).regex(/^[^\0\p{Cs}]*$/u),
  practiceStartYear: z.int().min(1900).refine(year => year <= new Date().getFullYear()).nullable().optional(),
  isDoctor: z.boolean().optional(), diplomaIds: ids.max(100).optional(),
  vkVideo: vkSource.nullish(), videoCoverId: z.uuid().nullish(),
  portraitId: z.uuid().nullable(), videoAssetId: z.uuid().nullable(),
  portraitPlacements: z.strictObject({ primary: placement, secondary: placement, catalogue: placement }).optional(),
  portraitWidth: z.number().positive(), faceCenter: z.number().min(0).max(100),
  homePortrait: z.strictObject({
    role: z.enum(['primary','secondary']), x: z.number(), y: z.number(),
    width: z.number().positive(), height: z.number().positive(),
  }).nullable(),
  position, specializationIds: ids, branchIds: ids,
})

export const filters = z.strictObject({
  q: z.string().trim().max(100).regex(/^[^\0]*$/).optional(), status: status.optional(),
  branchId: z.uuid().optional(), specializationId: z.uuid().optional(), serviceId: z.uuid().optional(),
})

export async function readPeople(db: Pool | PoolClient, admin: boolean, id?: string, f: z.infer<typeof filters> = {}) {
  const { rows } = await db.query(`SELECT s.id,s.surname,s.given,s.description,s.position,
    s.portrait_width::float8 AS "portraitWidth",s.face_center::float8 AS "faceCenter",s.home_portrait AS "homePortrait",
    s.practice_start_year AS "practiceStartYear",s.is_doctor AS "isDoctor",
    (s.practice_source IS NOT NULL) AS "approximateStart",
    s.portrait_placements AS "portraitPlacements",
    ARRAY(SELECT t.specialization_id FROM specialist_specializations t WHERE t.specialist_id=s.id ORDER BY t.position) AS "specializationIds",
    ARRAY(SELECT t.title FROM specialist_specializations l JOIN specializations t ON t.id=l.specialization_id
      WHERE l.specialist_id=s.id ORDER BY l.position) AS tags,
    ARRAY(SELECT l.branch_id FROM specialist_branches l JOIN branches b ON b.id=l.branch_id
      WHERE l.specialist_id=s.id AND ($1 OR b.status='published') ORDER BY l.position) AS "branchIds",
    ${admin ? `s.status,s.revision,s.vk_video AS "vkVideo",s.video_cover_id AS "videoCoverId",s.portrait_id AS "portraitId",v.asset_id AS "videoAssetId",
    s.practice_source AS "practiceSource",
    ARRAY(SELECT d.asset_id FROM specialist_diplomas d WHERE d.specialist_id=s.id ORDER BY d.position) AS "diplomaIds"` :
    `'/api/v1/media/specialists/'||s.id||'/'||s.portrait_id||'/portrait/1.webp' AS portrait,
    ARRAY(SELECT '/api/v1/media/specialists/'||s.id||'/'||d.asset_id||'/image/1.webp'
      FROM specialist_diplomas d WHERE d.specialist_id=s.id ORDER BY d.position) AS diplomas,
    CASE WHEN s.is_doctor THEN '/api/v1/media/specialists/'||s.id||'/'||s.video_cover_id||'/image/1.webp' END AS "videoCover",
    CASE WHEN s.is_doctor THEN coalesce(s.vk_video, CASE WHEN EXISTS (
      SELECT FROM media_assets a JOIN media_variants m ON m.asset_id=a.id WHERE a.id=v.asset_id AND a.state='ready'
        AND m.profile='playback' AND m.recipe=1 AND m.mime='video/mp4'
    ) THEN '/api/v1/media/videos/'||v.id||'/'||v.asset_id||'/playback/1.mp4' END) END AS video`}
    FROM specialists s LEFT JOIN videos v ON v.id=s.video_id AND ($1 OR (v.status='published' AND v.published_at<=now()))
    WHERE ($1::boolean OR s.status='published') AND ($2::uuid IS NULL OR s.id=$2)
      AND ($3::text IS NULL OR s.status=$3)
      AND ($4::text IS NULL OR strpos(lower(s.surname||' '||s.given||' '||s.description),lower($4))>0)
      AND ($5::uuid IS NULL OR EXISTS (SELECT FROM specialist_branches l JOIN branches b ON b.id=l.branch_id
        WHERE l.specialist_id=s.id AND l.branch_id=$5 AND ($1 OR b.status='published')))
      AND ($6::uuid IS NULL OR EXISTS (SELECT FROM specialist_specializations l
        WHERE l.specialist_id=s.id AND l.specialization_id=$6))
      AND ($7::uuid IS NULL OR EXISTS (SELECT FROM service_specialists l JOIN services x ON x.id=l.service_id
        WHERE l.specialist_id=s.id AND l.service_id=$7 AND ($1 OR (x.status='published' AND x.category_id IN (
          WITH RECURSIVE visible AS (SELECT id FROM service_categories WHERE status='published' AND parent_id IS NULL
          UNION ALL SELECT c.id FROM service_categories c JOIN visible p ON c.parent_id=p.id WHERE c.status='published')
          SELECT id FROM visible)))))
    ORDER BY s.position,s.created_at DESC,s.id`, [admin,id,f.status,f.q,f.branchId,f.specializationId,f.serviceId])
  return rows
}

export async function readTags(db: Pool | PoolClient, admin: boolean, id?: string) {
  return (await db.query(`SELECT id,title,position${admin ? ',revision' : ''} FROM specializations t
    WHERE ($1::uuid IS NULL OR id=$1) AND ($2 OR EXISTS (
      SELECT FROM specialist_specializations l JOIN specialists s ON s.id=l.specialist_id
      WHERE l.specialization_id=t.id AND s.status='published'))
    ORDER BY position,title,id`, [id,admin])).rows
}

export function requirePortrait(id: string | null) {
  if (!id) throw new ContentError(422, 'PORTRAIT_REQUIRED', 'Для публикации нужен портрет.')
}

export async function savePerson(db: PoolClient, id: string, data: z.infer<typeof person>,
  current?: { status: string; video_id: string | null; vk_video?: string | null; video_cover_id?: string | null; is_doctor?: boolean }, user?: string) {
  const vk = data.vkVideo === undefined && !data.videoAssetId ? current?.vk_video : data.vkVideo
  if (vk && data.videoAssetId) throw new ContentError(422,'VALIDATION_FAILED','Оставьте файл или ссылку VK Видео.')
  const poster = data.videoCoverId === undefined && (vk || data.videoAssetId) ? current?.video_cover_id : data.videoCoverId
  if (poster && !vk && !data.videoAssetId) throw new ContentError(422,'INVALID_MEDIA','Для обложки нужна видеовизитка.')
  if (!(data.isDoctor ?? current?.is_doctor)) {
    const changedFile = data.videoAssetId && !(await db.query(
      'SELECT FROM videos WHERE id=$1 AND asset_id=$2', [current?.video_id,data.videoAssetId])).rowCount
    if (changedFile || (vk && vk !== current?.vk_video) || (poster && poster !== current?.video_cover_id)) {
      throw new ContentError(422,'VALIDATION_FAILED','Видеовизитка доступна только врачам.')
    }
  }
  await checkPoster(db,poster,user,'specialists',id)
  const state = current?.status ?? 'draft'
  if (state === 'published') requirePortrait(data.portraitId)
  for (const [asset,profile] of [[data.portraitId,'portrait'],[data.videoAssetId,'playback']]) {
    if (!asset) continue
    const checked = await db.query(`SELECT FROM media_assets a JOIN media_variants m ON m.asset_id=a.id
      WHERE a.id=$1 AND a.state='ready' AND m.profile=$2 AND m.recipe=1
      AND m.mime=CASE WHEN $2='portrait' THEN 'image/webp' ELSE 'video/mp4' END
      AND a.kind=CASE WHEN $2='portrait' THEN 'image' ELSE 'video' END
      AND (a.uploader_id IS NOT DISTINCT FROM $3 OR EXISTS (
        SELECT FROM specialists s LEFT JOIN videos v ON v.id=s.video_id
        WHERE s.id=$4 AND a.id IN (s.portrait_id,v.asset_id))) FOR UPDATE OF a`, [asset,profile,user,id])
    if (!checked.rowCount) throw new ContentError(422,'INVALID_MEDIA','Проверьте доступ и готовность файла.')
  }
  if (data.diplomaIds?.length) {
    const checked = await db.query(`SELECT a.id FROM media_assets a JOIN media_variants m ON m.asset_id=a.id
      WHERE a.id=ANY($1::uuid[]) AND a.kind='image' AND a.state='ready'
        AND m.profile='image' AND m.recipe=1 AND m.mime='image/webp'
        AND (a.uploader_id IS NOT DISTINCT FROM $2 OR EXISTS (
          SELECT FROM specialist_diplomas d WHERE d.specialist_id=$3 AND d.asset_id=a.id))
      ORDER BY a.id FOR UPDATE OF a`, [data.diplomaIds,user,id])
    if (checked.rowCount !== data.diplomaIds.length) {
      throw new ContentError(422,'INVALID_MEDIA','Проверьте доступ и готовность дипломов.')
    }
  }
  // An uploaded clip belongs to this card. Its video row shares the card UUID.
  await finishVideoUpload(db,data.videoAssetId)
  let video = null
  if (data.videoAssetId) {
    const title = data.surname + ' ' + data.given
    video = id
    if (current?.video_id === id) {
      await db.query('UPDATE videos SET title=$2,asset_id=$3 WHERE id=$1',[id,title,data.videoAssetId])
    } else {
      await db.query(`INSERT INTO videos(id,title,asset_id,status,published_at)
        VALUES ($1,$2,$3,$4,CASE WHEN $4='published' THEN now() END)
        ON CONFLICT (id) DO UPDATE SET title=$2,asset_id=$3,status=$4,published_at=excluded.published_at`, [id,title,data.videoAssetId,state])
    }
  }
  const args = [id,data.surname,data.given,data.description,data.position,data.portraitWidth,data.faceCenter,
    data.homePortrait,data.portraitId,video,data.portraitPlacements,data.practiceStartYear,data.isDoctor,vk ?? null,poster ?? null]
  await db.query(current
    ? `UPDATE specialists SET surname=$2,given=$3,description=$4,position=$5,portrait_width=$6,
      face_center=$7,home_portrait=$8,portrait_id=$9,video_id=$10,vk_video=$14,video_cover_id=$15,
      portrait_placements=coalesce($11,portrait_placements),is_doctor=coalesce($13,is_doctor),
      practice_source=CASE WHEN $16 AND practice_start_year IS DISTINCT FROM $12::smallint THEN NULL ELSE practice_source END,
      practice_start_year=CASE WHEN $16 THEN $12::smallint ELSE practice_start_year END WHERE id=$1`
    : `INSERT INTO specialists(id,surname,given,description,position,portrait_width,face_center,home_portrait,portrait_id,video_id,
      portrait_placements,practice_start_year,is_doctor,vk_video,video_cover_id)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,coalesce($11,'{}'::jsonb),$12,coalesce($13,false),$14,$15)`,
    current ? [...args,data.practiceStartYear !== undefined] : args)
  if (current?.video_id === id && !video) await releaseVideo(db,id)
  for (const [table,column,links] of [
    ['specialist_branches','branch_id',data.branchIds],
    ['specialist_specializations','specialization_id',data.specializationIds],
    ['specialist_diplomas','asset_id',data.diplomaIds],
  ] as const) {
    if (!links) continue
    if (current) await db.query(`DELETE FROM ${table} WHERE specialist_id=$1`,[id])
    if (links.length) await db.query(`INSERT INTO ${table}(specialist_id,${column},position)
      SELECT $1,item,ord-1 FROM unnest($2::uuid[]) WITH ORDINALITY AS links(item,ord)`,[id,links])
  }
}
