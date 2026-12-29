import type { PoolClient } from 'pg'

// A primary video can also be selected from the library in another publication or device.
export async function releaseVideo(db: PoolClient, id: string) {
  await db.query(`DELETE FROM videos WHERE id=$1
    AND NOT EXISTS (SELECT FROM article_blocks WHERE video_id=$1)
    AND NOT EXISTS (SELECT FROM services WHERE video_id=$1)
    AND NOT EXISTS (SELECT FROM service_videos WHERE video_id=$1)
    AND NOT EXISTS (SELECT FROM equipment_videos WHERE video_id=$1)`, [id])
}
