import { visiblePlacement } from './page-videos.js'
import { pipeline } from 'node:stream/promises'
import type { Request, Response } from 'express'
import { showDemoReviews } from '../../config.js'
import { recordChange } from '../../db/audit.js'
import { transaction } from '../../db/pool.js'
import { populatedPriceCategories, visiblePriceCategories } from '../prices/read.js'
import type { Media } from './files.js'
import { missing, type Actor } from './uploads.js'

type FileInfo = { object_key: string; mime: string; bytes: string; sha256: Buffer }

async function send(media: Media, req: Request, res: Response, file: FileInfo) {
  const size = Number(file.bytes)
  const etag = '"' + file.sha256.toString('hex') + '"'
  res.set({ 'Content-Type': file.mime, 'Accept-Ranges': 'bytes', ETag: etag,
    'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer' })
  if (req.fresh) { res.status(304).end(); return }
  let start = 0
  let length = size
  if (req.get('Range') && (!req.get('If-Range') || req.get('If-Range') === etag)) {
    const ranges = req.range(size)
    if (!Array.isArray(ranges) || ranges.type !== 'bytes' || ranges.length !== 1) {
      res.status(416).set('Content-Range', 'bytes */' + size).end()
      return
    }
    const range = ranges[0]
    start = range.start
    length = range.end - start + 1
    res.status(206).set('Content-Range', `bytes ${start}-${range.end}/${size}`)
  }
  res.set('Content-Length', String(length))
  if (req.method === 'HEAD') { res.end(); return }
  const stream = await media.storage.getPartialObject(media.bucket, file.object_key, start, length)
  if (res.destroyed) { stream.destroy(); return }
  await pipeline(stream, res)
}

export async function privateFile(media: Media, req: Request, res: Response, actor: Actor) {
  const id = String(req.params.id)
  const profile = String(req.params.profile)
  const original = profile === 'original'
  const result = await media.pool.query<FileInfo>(original
    ? `SELECT object_key,mime,bytes,sha256 FROM media_assets
       WHERE id=$1 AND uploader_id IS NOT DISTINCT FROM $2 AND state='ready'`
    : `SELECT v.object_key,v.mime,v.bytes,v.sha256 FROM media_assets a JOIN media_variants v ON a.id=v.asset_id
       WHERE a.id=$1 AND a.state='ready' AND v.profile=$3 AND v.recipe=1
         AND (a.uploader_id IS NOT DISTINCT FROM $2 OR
           (v.profile='image' AND (EXISTS (SELECT FROM videos WHERE cover_id=a.id)
             OR EXISTS (SELECT FROM service_videos WHERE video_cover_id=a.id)
             OR EXISTS (SELECT FROM equipment_videos WHERE video_cover_id=a.id)
             OR EXISTS (SELECT FROM article_blocks WHERE video_cover_id=a.id)
             OR EXISTS (SELECT FROM reviews WHERE video_cover_id=a.id)
             OR EXISTS (SELECT FROM specialists WHERE video_cover_id=a.id))) OR
           (v.profile='image' AND EXISTS (SELECT FROM specialist_diplomas WHERE asset_id=a.id)) OR
           (v.profile='image' AND EXISTS (SELECT FROM products WHERE image_id=a.id)) OR
           (v.profile='image' AND EXISTS (SELECT FROM price_items WHERE image_id=a.id)) OR
           (v.profile='image' AND EXISTS (SELECT FROM price_categories WHERE image_id=a.id)) OR
           (v.profile='image' AND EXISTS (SELECT FROM reviews WHERE avatar_id=a.id)) OR
           EXISTS (SELECT FROM review_media m WHERE m.asset_id=a.id AND
             v.profile=CASE m.kind WHEN 'photo' THEN 'work-preview' ELSE 'playback' END) OR
           (v.profile IN ('work-preview','thumb') AND EXISTS (SELECT FROM work_photos WHERE asset_id=a.id)) OR
           (v.profile='portrait' AND EXISTS (SELECT FROM specialists WHERE portrait_id=a.id)) OR
           (v.profile='playback' AND EXISTS (SELECT FROM videos x WHERE x.asset_id=a.id)) OR
           (v.profile='image' AND EXISTS (SELECT FROM article_blocks WHERE image_id=a.id)) OR
           EXISTS (SELECT FROM articles p LEFT JOIN videos x ON x.id=p.video_id WHERE
             (v.profile='image' AND a.id IN (p.image_id,p.cover_id,x.cover_id)) OR
             (v.profile='playback' AND a.id=x.asset_id)) OR
           (v.profile='image' AND (EXISTS (SELECT FROM branch_media WHERE asset_id=a.id) OR
             EXISTS (SELECT FROM promotions WHERE a.id IN (image_id,hero_image_id)) OR
             EXISTS (SELECT FROM loyalty_program WHERE image_id=a.id) OR EXISTS (SELECT FROM loyalty_offers WHERE image_id=a.id) OR EXISTS (SELECT FROM services WHERE a.id IN (card_image_id,hero_image_id,catalogue_image_id)))))`,
  original ? [id, actor.telegramId] : [id, actor.telegramId, profile])
  if (!result.rowCount) throw missing()
  if (original) {
    await transaction(media.pool, client => recordChange(client, {
      ...actor, action: 'media.original', entity: 'media', entityId: id, fields: [],
    }))
    res.set('Content-Disposition', 'attachment')
  }
  await send(media, req, res, result.rows[0])
}

// Only static SQL fragments may enter this map. All IDs and profile names are parameters.
const visible = new Map([
  ['branches', `SELECT FROM branches b JOIN branch_media m ON m.branch_id=b.id
    WHERE b.id=$4 AND b.status='published' AND m.asset_id=v.asset_id AND v.profile='image'`],
  ['reviews', `SELECT FROM reviews r WHERE r.id=$4 AND r.status='published' AND r.deleted_at IS NULL
    AND ($5 OR r.demo_key IS NULL)
    AND ((v.asset_id IN (r.avatar_id,r.video_cover_id) AND v.profile='image') OR EXISTS
      (SELECT FROM review_media m WHERE m.review_id=r.id AND m.asset_id=v.asset_id
        AND v.profile=CASE m.kind WHEN 'photo' THEN 'work-preview' ELSE 'playback' END))`],
  ['works', `SELECT FROM works w JOIN work_photos p ON p.work_id=w.id
    WHERE w.id=$4 AND w.status='published'
    AND p.asset_id=v.asset_id AND v.profile=p.preview_profile AND v.recipe=p.preview_recipe
    AND (NOT EXISTS (SELECT FROM work_services WHERE work_id=w.id) OR EXISTS (SELECT FROM work_services l
      JOIN services s ON s.id=l.service_id WHERE l.work_id=w.id AND s.status='published'))
    AND (SELECT count(*) FROM work_photos WHERE work_id=w.id)=2`],
  ['specialists', `SELECT FROM specialists WHERE id=$4 AND status='published' AND (
    (is_doctor AND video_cover_id=v.asset_id AND v.profile='image') OR (portrait_id=v.asset_id AND v.profile='portrait') OR (v.profile='image' AND EXISTS (
      SELECT FROM specialist_diplomas d WHERE d.specialist_id=$4 AND d.asset_id=v.asset_id)))`],
  ['products', `SELECT FROM products WHERE id=$4 AND status='published' AND image_id=v.asset_id AND v.profile='image'`],
  ['prices', `WITH RECURSIVE ${visiblePriceCategories}
    SELECT FROM price_items i JOIN price_item_categories pc ON pc.price_item_id=i.id
      WHERE i.id=$4 AND i.status='published' AND i.image_id=v.asset_id AND v.profile IN ('image','thumb')
        AND pc.category_id IN (SELECT id FROM price_tree)`],
  ['price-categories', `WITH RECURSIVE ${populatedPriceCategories}
    SELECT FROM price_categories c WHERE c.id=$4 AND c.image_id=v.asset_id AND v.profile IN ('image','thumb')
      AND c.id IN (SELECT id FROM populated)`],
  ['services', `SELECT FROM services WHERE id=$4 AND status='published'
    AND ((v.asset_id=card_image_id AND v.profile IN ('image','thumb'))
      OR (v.asset_id IN (hero_image_id,catalogue_image_id) AND v.profile='image')
      OR (v.profile='image' AND EXISTS (SELECT FROM service_videos l JOIN videos x ON x.id=l.video_id
        WHERE l.service_id=$4 AND l.video_cover_id=v.asset_id AND ${visiblePlacement})))`],
  ['promotions', `SELECT FROM promotions WHERE id=$4 AND status='published' AND starts_at<=now() AND (ends_at IS NULL OR ends_at>now())
    AND v.asset_id IN (image_id,hero_image_id) AND v.profile='image'`],
  ['loyalty', `SELECT FROM loyalty_program WHERE id=$4 AND status='published' AND image_id=v.asset_id AND v.profile='image'`],
  ['offers', `SELECT FROM loyalty_offers WHERE id=$4 AND status='published' AND image_id=v.asset_id AND v.profile='image'
    AND EXISTS (SELECT FROM loyalty_program WHERE status='published')`],
  ['articles', `SELECT FROM articles a WHERE a.id=$4 AND a.status='published' AND a.published_at<=now()
    AND ((v.profile='image' AND (v.asset_id IN (a.image_id,a.cover_id) OR EXISTS
      (SELECT FROM article_blocks b LEFT JOIN videos x ON x.id=b.video_id WHERE b.article_id=a.id AND
        (v.asset_id=b.image_id OR (v.asset_id=b.video_cover_id AND x.status='published' AND x.published_at<=now()
          AND NOT EXISTS (SELECT FROM specialists s WHERE s.video_id=x.id AND (s.status<>'published' OR NOT s.is_doctor)))))))
      OR (v.profile='portrait' AND a.author_portrait_id=v.asset_id))`],
  ['equipment', `SELECT FROM equipment_videos l JOIN videos x ON x.id=l.video_id
    WHERE l.equipment_id=$4 AND l.video_cover_id=v.asset_id AND v.profile='image'
      AND ${visiblePlacement}`],
  ['videos', `SELECT FROM videos WHERE id=$4 AND status='published' AND published_at<=now()
    AND NOT EXISTS (SELECT FROM specialists s WHERE s.video_id=$4 AND (s.status<>'published' OR NOT s.is_doctor))
    AND (EXISTS (SELECT FROM specialists t WHERE t.video_id=$4 AND t.status='published' AND t.is_doctor)
      OR EXISTS (SELECT FROM articles p WHERE p.video_id=$4 AND p.status='published' AND p.published_at<=now())
      OR EXISTS (SELECT FROM services s WHERE s.video_id=$4 AND s.status='published')
      OR EXISTS (SELECT FROM equipment_videos WHERE video_id=$4 AND published_at<=now())
      OR EXISTS (SELECT FROM service_videos l JOIN services s ON s.id=l.service_id
        WHERE l.video_id=$4 AND l.published_at<=now() AND s.status='published')
      OR EXISTS (SELECT FROM article_blocks b JOIN articles a ON a.id=b.article_id
        WHERE b.video_id=$4 AND a.status='published' AND a.published_at<=now()))
    AND ((asset_id=v.asset_id AND v.profile='playback') OR (cover_id=v.asset_id AND v.profile='image'))`],
])

export async function publicFile(media: Media, req: Request, res: Response) {
  const { owner, ownerId, id, profile, recipe, ext } = req.params
  const link = visible.get(String(owner))
  if (!link || recipe !== '1' || ext !== (profile === 'playback' ? 'mp4' : 'webp')) throw missing()
  const { rows: [file] } = await media.pool.query<FileInfo>(`SELECT v.object_key,v.mime,v.bytes,v.sha256 FROM media_variants v JOIN media_assets a ON a.id=v.asset_id
    WHERE a.state='ready' AND v.asset_id=$1 AND v.profile=$2 AND v.recipe=$3 AND EXISTS (${link})`,
  [id, profile, recipe, ownerId, ...(owner === 'reviews' ? [showDemoReviews(process.env)] : [])])
  if (!file || file.mime !== (ext === 'mp4' ? 'video/mp4' : 'image/webp')) throw missing()
  if (owner === 'branches') {
    res.set('Cache-Control', 'public, max-age=300, must-revalidate')
  }
  await send(media, req, res, file)
}
