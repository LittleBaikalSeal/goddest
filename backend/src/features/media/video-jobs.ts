import type { Pool, PoolClient } from 'pg'
import { recordChange } from '../../db/audit.js'
import { transaction } from '../../db/pool.js'
import { MediaError } from './files.js'
import { missing, type Actor } from './uploads.js'

// pg_locks disappears with the worker connection even after an abrupt shutdown.
export const videoPhase = `CASE WHEN a.state='processing' AND EXISTS (
  SELECT FROM pg_locks WHERE locktype='advisory' AND classid=81020 AND objid=13
    AND objsubid=2 AND granted AND pid=a.worker_pid
) THEN 'processing' WHEN a.state='processing' THEN 'queued' ELSE a.state END`

export async function pendingVideos(pool: Pool, editor: string, user: Actor) {
  const { rows } = await pool.query(`SELECT a.id AS "assetId",a.revision,a.error_code AS "errorCode",
    a.video_editor AS editor,a.created_at AS "createdAt", ${videoPhase} AS phase FROM media_assets a
    WHERE (a.video_editor=$1 OR starts_with(a.video_editor,$1||':')) AND a.uploader_id IS NOT DISTINCT FROM $2
      AND a.kind='video' AND a.state IN ('processing','failed','ready')
      AND (a.state='processing' OR a.expires_at>now()) AND NOT media_in_use(a.id)
    ORDER BY a.created_at DESC LIMIT 50`, [editor,user.telegramId])
  return rows
}

export function retryVideo(pool: Pool, id: string, match: string | undefined, user: Actor) {
  return transaction(pool, async client => {
    const { rows: [job] } = await client.query(`SELECT revision,state FROM media_assets
      WHERE id=$1 AND uploader_id IS NOT DISTINCT FROM $2 AND kind='video'
      AND requested_profiles=ARRAY['playback'] AND upload_expires_at IS NULL FOR UPDATE`, [id,user.telegramId])
    if (!job) throw missing()
    if (!match) throw new MediaError(428,'PRECONDITION_REQUIRED','Укажите версию файла.')
    if (match !== '"' + job.revision + '"') throw new MediaError(412,'STALE_REVISION','Обновите состояние файла.')
    if (job.state !== 'failed') throw new MediaError(409,'BUSY','Повтор доступен после ошибки обработки.')
    const { rows: [updated] } = await client.query(`UPDATE media_assets SET state='processing',attempts=0,
      error_code=NULL,worker_pid=NULL,next_attempt_at=now() WHERE id=$1 RETURNING revision`,[id])
    await recordChange(client, { ...user, action:'media.retry', entity:'media', entityId:id,
      oldRevision:job.revision, newRevision:updated.revision, fields:['state'] })
    return { assetId:id, revision:updated.revision, phase:'queued' }
  })
}

// Once the editor has saved the attachment it must not resurface as an unfinished upload on unlink.
export async function finishVideoUpload(db: PoolClient, asset: string | null | undefined) {
  if (asset) await db.query('UPDATE media_assets SET video_editor=NULL WHERE id=$1 AND video_editor IS NOT NULL',[asset])
}
