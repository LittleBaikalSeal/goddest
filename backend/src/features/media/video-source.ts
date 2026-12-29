import type { PoolClient } from 'pg'
import { z } from 'zod'
import { vkVideo } from '../../../../shared/vk-video.mjs'
import { ContentError } from '../../content-errors.js'

export const vkSource = z.string().trim().max(512).refine(value => !!vkVideo(value)).transform(vkVideo)

export async function checkPoster(db: PoolClient, id: string | null | undefined, user: string | undefined,
  owner: 'specialists' | 'reviews' | 'service_videos' | 'equipment_videos' | 'article_blocks', ownerId: string) {
  if (!id) return
  const key = owner === 'article_blocks' ? 'article_id' : owner === 'equipment_videos' ? 'equipment_id' : owner === 'service_videos' ? 'service_id' : 'id'
  const result = await db.query(`SELECT FROM media_assets a JOIN media_variants v ON v.asset_id=a.id
    WHERE a.id=$1 AND a.kind='image' AND a.state='ready' AND v.profile='image' AND v.recipe=1 AND v.mime='image/webp'
      AND (a.uploader_id IS NOT DISTINCT FROM $2 OR EXISTS
        (SELECT FROM ${owner} WHERE ${key}=$3 AND video_cover_id=a.id)) FOR UPDATE OF a`, [id,user,ownerId])
  if (!result.rowCount) throw new ContentError(422,'INVALID_MEDIA','Проверьте доступ и готовность обложки видео.')
}
