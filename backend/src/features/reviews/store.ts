import { finishVideoUpload } from '../media/video-jobs.js'
import { checkPoster, vkSource } from '../media/video-source.js'
import type { PoolClient } from 'pg'
import { z } from 'zod'
import { ContentError } from '../../content-errors.js'
import { showDemoReviews } from '../../config.js'
import { reviewLimits } from './media.js'

const ids = (max: number) => z.array(z.uuid().toLowerCase()).max(max).refine(a => new Set(a).size === a.length)
export const links = z.strictObject({ serviceIds: ids(300), specialistIds: ids(300) })
export const fields = links.extend({
  author: z.string().trim().min(1).max(200).regex(/^[^\0\p{Cs}]*$/u), date: z.iso.date(),
  branchId: z.uuid().nullable(), source: z.enum(['manual','yandex','2gis']),
  rating: z.number().min(1).max(5), text: z.string().trim().max(reviewLimits.text).regex(/^[^\0\p{Cs}]*$/u),
  vkVideo: vkSource.nullish(), videoCoverId: z.uuid().nullish(),
  photos: ids(reviewLimits.photos), video: z.uuid().nullable(), status: z.enum(['pending','published']),
}).refine(data => data.text || data.photos.length || data.video || data.vkVideo, 'Добавьте текст, фото или видео.')

export async function readReviews(db: PoolClient, admin: boolean, id?: string) {
  const { rows } = await db.query(`WITH RECURSIVE visible AS (
    SELECT id FROM service_categories WHERE parent_id IS NULL AND status='published'
    UNION ALL SELECT c.id FROM service_categories c JOIN visible p ON p.id=c.parent_id WHERE c.status='published'
  )
  SELECT r.id,r.clinic_key IS NOT NULL AS "fromClinicSite",r.demo_key IS NOT NULL AS "isDemo",r.author,r.body AS text,r.rating::float8 AS rating,
    coalesce(r.date_label,to_char(r.reviewed_at AT TIME ZONE 'UTC','YYYY-MM-DD')) AS date,
    coalesce(s.provider,r.manual_provider) AS source,coalesce(b.address,'') AS branch,b.id AS "branchId",
    r.published_at AS "publishedAt",r.pin_position AS "pinPosition",
    ${admin ? `r.revision,r.status,r.video_cover_id AS "videoCoverId",coalesce(r.source_id::text,'manual') AS "sourceId",` : ''}
    ARRAY(SELECT l.service_id FROM review_services l JOIN services x ON x.id=l.service_id
      WHERE l.review_id=r.id AND ($1 OR (x.status='published' AND x.category_id IN (SELECT id FROM visible)))
      ORDER BY l.service_id) AS "serviceIds",
    ARRAY(SELECT l.specialist_id FROM review_specialists l JOIN specialists x ON x.id=l.specialist_id
      WHERE l.review_id=r.id AND ($1 OR x.status='published') ORDER BY l.specialist_id) AS "specialistIds",
    CASE WHEN r.avatar_id IS NOT NULL THEN '/api/v1/media/reviews/'||r.id||'/'||r.avatar_id||'/image/1.webp' END AS avatar,
    coalesce(files.photos,'[]') AS photos,
    (CASE WHEN r.vk_video IS NOT NULL THEN jsonb_build_object('id',r.id,'kind','video','url',r.vk_video,'vk',r.vk_video)
       ELSE files.video END) || jsonb_build_object('cover','/api/v1/media/reviews/'||r.id||'/'||r.video_cover_id||'/image/1.webp') AS video
  FROM reviews r LEFT JOIN review_sources s ON s.id=r.source_id
  LEFT JOIN branches b ON b.id=coalesce(r.branch_id,s.branch_id) AND ($1 OR b.status='published')
  CROSS JOIN LATERAL (
    SELECT jsonb_agg(file ORDER BY position) FILTER (WHERE kind='photo') AS photos,
      (jsonb_agg(file) FILTER (WHERE kind='video'))->0 AS video FROM (
      SELECT m.kind,m.position,jsonb_build_object('id',m.asset_id,'kind',m.kind,'mime',v.mime,
        'width',v.width,'height',v.height,'url','/api/v1/media/reviews/'||r.id||'/'||m.asset_id||'/'||
        v.profile||'/1.'||CASE m.kind WHEN 'photo' THEN 'webp' ELSE 'mp4' END) AS file
      FROM review_media m JOIN media_assets a ON a.id=m.asset_id AND a.state='ready' JOIN media_variants v ON v.asset_id=m.asset_id AND v.recipe=1
        AND v.profile=CASE m.kind WHEN 'photo' THEN 'work-preview' ELSE 'playback' END
      WHERE m.review_id=r.id
    ) attachments
  ) files
  WHERE r.deleted_at IS NULL AND ($1 OR r.status='published') AND ($2::uuid IS NULL OR r.id=$2)
    AND ($1 OR $3 OR r.demo_key IS NULL)
  ORDER BY r.imported_at DESC,r.id`, [admin,id,showDemoReviews(process.env)])
  return rows.map(row => ({ ...row, video: row.video ?? undefined, avatar: row.avatar ?? undefined }))
}

export async function saveLinks(db: PoolClient, id: string, data: z.output<typeof links>) {
  await db.query('DELETE FROM review_services WHERE review_id=$1', [id])
  await db.query('DELETE FROM review_specialists WHERE review_id=$1', [id])
  await db.query('INSERT INTO review_services(review_id,service_id) SELECT $1,unnest($2::uuid[])', [id,data.serviceIds])
  await db.query('INSERT INTO review_specialists(review_id,specialist_id) SELECT $1,unnest($2::uuid[])', [id,data.specialistIds])
}

export async function saveManualReview(db: PoolClient, id: string, data: z.output<typeof fields>, create: boolean, uploader?: string) {
  if (data.branchId && !(await db.query(`SELECT FROM branches WHERE id=$1 AND (status='published' OR
    EXISTS (SELECT FROM reviews WHERE id=$2 AND branch_id=$1))`, [data.branchId,id])).rowCount)
    throw new ContentError(422,'VALIDATION_FAILED','Выберите действующий филиал.')
  if ((data.video && data.vkVideo) || (data.videoCoverId && !data.video && !data.vkVideo)) {
    throw new ContentError(422,'VALIDATION_FAILED','Укажите один источник видео.')
  }
  await checkPoster(db,data.videoCoverId,uploader,'reviews',id)
  const assets = [...data.photos, ...(data.video ? [data.video] : [])]
  if (assets.length) {
    const ready = await db.query(`SELECT FROM media_assets a JOIN media_variants v ON v.asset_id=a.id AND v.recipe=1
      WHERE a.id=ANY($1::uuid[]) AND a.state='ready'
        AND v.profile=CASE WHEN a.id=$2 THEN 'playback' ELSE 'work-preview' END
        AND a.requested_profiles=ARRAY[v.profile]
        AND a.bytes<=CASE WHEN a.id=$2 THEN $5::bigint ELSE $6::bigint END
        AND ((a.uploader_id IS NOT DISTINCT FROM $3 AND NOT media_in_use(a.id)) OR EXISTS
          (SELECT FROM review_media WHERE review_id=$4 AND asset_id=a.id))
      ORDER BY a.id FOR UPDATE OF a`, [assets,data.video,uploader,id,reviewLimits.videoBytes,reviewLimits.photoBytes])
    if (ready.rowCount !== assets.length) throw new ContentError(422,'VALIDATION_FAILED','Проверьте фотографии и видео отзыва.')
  }
  const args = [id,data.author,data.date,data.text,data.rating,data.source,data.branchId,data.status,data.vkVideo,data.videoCoverId]
  if (create) {
    await db.query(`INSERT INTO reviews(id,author,reviewed_at,body,rating,manual_provider,branch_id,status,vk_video,video_cover_id,published_at)
      VALUES($1,$2,$3::timestamp AT TIME ZONE 'UTC',$4,$5,$6,$7,$8,$9,$10,CASE WHEN $8='published' THEN now() END)`, args)
  } else {
    await db.query(`UPDATE reviews SET author=$2,reviewed_at=$3::timestamp AT TIME ZONE 'UTC',date_label=NULL,body=$4,rating=$5,manual_provider=$6,
      branch_id=$7,status=$8,vk_video=$9,video_cover_id=$10,pin_position=CASE WHEN $8='published' THEN pin_position END,
      published_at=CASE WHEN $8='published' THEN coalesce(published_at,now()) END WHERE id=$1`, args)
    await db.query('DELETE FROM review_media WHERE review_id=$1', [id])
  }
  await db.query(`INSERT INTO review_media(review_id,asset_id,kind,position)
    SELECT $1,id,'photo',n-1 FROM unnest($2::uuid[]) WITH ORDINALITY t(id,n)`, [id,data.photos])
  await finishVideoUpload(db,data.video)
  if (data.video) await db.query("INSERT INTO review_media(review_id,asset_id,kind,position) VALUES($1,$2,'video',0)", [id,data.video])
  await saveLinks(db,id,data)
}
