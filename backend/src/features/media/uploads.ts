import { log, elapsed } from '../../logger.js'
import { failureCode } from './failure.js'
import type { Readable } from 'node:stream'
import { createHash, randomUUID } from 'node:crypto'
import { join } from 'node:path'
import type { Request } from 'express'
import { z } from 'zod'
import { recordChange } from '../../db/audit.js'
import { transaction } from '../../db/pool.js'
import { maxVideoBytes, MediaError, receive, withTemp, type Media } from './files.js'
import { maxImageBytes, renderImage } from './images.js'
import { reviewLimits } from '../reviews/media.js'
import { inspectVideo, requireVideoSpace } from './video.js'

export type Actor = { actor: 'telegram' | 'development' | 'bot'; telegramId?: string; requestId: string }
export const editorKey = z.string().max(120).regex(/^(doctor|article|block|equipment|service|review):(new|[0-9a-f-]{36})(:[0-9]+){0,2}$/)
const params = z.strictObject({
  purpose: z.enum(['work', 'review', 'portrait', 'card', 'price', 'article', 'interior', 'video', 'review-video']),
  editor: editorKey.optional(),
  fileName: z.string().trim().min(1).max(255).regex(/^[^\p{Cc}\\/]+$/u).optional(),
})

export async function upload(media: Media, req: Request, actor: Actor) {
  const input = params.safeParse(req.query)
  if (!input.success) throw new MediaError(422, 'VALIDATION_FAILED', 'Проверьте назначение и имя файла.')
  if (req.get('Content-Encoding') && req.get('Content-Encoding') !== 'identity') {
    throw new MediaError(415, 'INVALID_MEDIA', 'Отправьте файл без сжатия HTTP.')
  }
  return uploadStream(media, req, actor, input.data, req.get('Content-Length'))
}

export async function uploadStream(media: Media, stream: Readable, actor: Actor,
  { purpose, fileName, editor }: z.infer<typeof params>, length?: string) {
  if (editor && ((editor.startsWith('review:') ? 'review-video' : 'video') !== purpose)) {
    throw new MediaError(422,'VALIDATION_FAILED','Проверьте назначение видео.')
  }
  const video = purpose === 'video' || purpose === 'review-video'
  const id = randomUUID()
  const key = 'originals/' + id + '/source'
  const { pool, storage, bucket } = media
  const start = performance.now()
  const fields = { requestId:actor.requestId, assetId:id, kind:video ? 'video' : 'image' }
  let stage: Parameters<typeof failureCode>[1] = 'UNKNOWN'
  let size: number | undefined
  log('info','media.upload_started',{...fields,bytes:length ? Number(length) : undefined})
  try {
    if (video) await requireVideoSpace(media.tmpDir)
    return await withTemp(media.tmpDir, async dir => {
      const path = join(dir, 'source')
      const limit = purpose === 'review-video' ? reviewLimits.videoBytes : video ? maxVideoBytes : maxImageBytes
      const { bytes, sha } = await receive(stream, path, limit, length)
      size = bytes
      stage = 'FORMAT'
      const image = video ? null : await renderImage(path, purpose)
      const info = image ?? await inspectVideo(path)
      const variants = (image?.variants ?? []).map(({ data, profile, info }) => ({
        data, profile, info, key: 'variants/' + id + '/' + profile + '/1.webp',
        sha: createHash('sha256').update(data).digest(),
      }))
      // Even a lost COMMIT acknowledgement can mean success. Only the delayed GC
      // may remove unregistered objects, after looking them up in PostgreSQL.
      stage = 'STORAGE'
      await storage.fPutObject(bucket, key, path, { 'Content-Type': info.mime })
      for (const variant of variants) {
        await storage.putObject(bucket, variant.key, variant.data, variant.data.length, { 'Content-Type': 'image/webp' })
      }
      const state = video ? 'processing' : 'ready'
      stage = 'DATABASE'
      const revision = await transaction(pool, async client => {
        const result = await client.query(`INSERT INTO media_assets
          (id,kind,state,requested_profiles,object_key,original_name,mime,bytes,sha256,width,height,duration_ms,uploader_id,video_editor,next_attempt_at)
          VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,CASE WHEN $3='processing' THEN now() END)
          RETURNING revision`, [id, video ? 'video' : 'image', state, video ? ['playback'] : variants.map(v => v.profile),
          key, fileName, info.mime, bytes, sha, info.width, info.height, 'duration' in info ? info.duration : null, actor.telegramId, video ? editor : null])
        for (const v of variants) {
          await client.query(`INSERT INTO media_variants(asset_id,profile,recipe,object_key,mime,bytes,sha256,width,height)
            VALUES ($1,$2,1,$3,'image/webp',$4,$5,$6,$7)`, [id, v.profile, v.key, v.data.length, v.sha, v.info.width, v.info.height])
        }
        const revision = result.rows[0].revision
        await recordChange(client, { ...actor, action: 'media.upload', entity: 'media', entityId: id,
          newRevision: revision, fields: ['kind', 'state', 'bytes'] })
        return revision
      })
      log('info','media.uploaded',{...fields,mime:info.mime,bytes,durationMs:elapsed(start)})
      if (video) log('info','video.queued',fields)
      const preview = variants.find(v => v.profile === 'work-preview')
      return { assetId: id, state, revision, bytes, width: info.width, height: info.height,
        ...(purpose === 'work' && preview && { preview: { width: preview.info.width, height: preview.info.height } }) }
    })
  } catch (error) {
    log(error instanceof MediaError && error.status < 500 ? 'warn' : 'error','media.upload_failed',
      {...fields,bytes:size,code:failureCode(error,stage),durationMs:elapsed(start)})
    throw error
  }
}

export const missing = () => new MediaError(404, 'NOT_FOUND', 'Файл не найден.')

export async function remove(media: Media, id: string, actor: Actor, match?: string) {
  await transaction(media.pool, async client => {
    const { rows: [asset] } = await client.query(`SELECT revision,state FROM media_assets
      WHERE id=$1 AND uploader_id IS NOT DISTINCT FROM $2 AND state<>'uploading' FOR UPDATE`, [id, actor.telegramId])
    if (!asset) throw missing()
    if (asset.state === 'deleting') return
    if (!match) throw new MediaError(428, 'PRECONDITION_REQUIRED', 'Укажите версию файла.')
    if (match !== '"' + asset.revision + '"') throw new MediaError(412, 'STALE_REVISION', 'Версия файла изменилась.', asset.revision)
    if (asset.state === 'processing') throw new MediaError(409, 'BUSY', 'Дождитесь обработки видео.')
    // Explicit discard bypasses only the unused-file grace period, never a reference.
    const expired = await client.query('UPDATE media_assets SET expires_at=now() WHERE id=$1 AND NOT media_in_use(id)', [id])
    if (!expired.rowCount) throw new MediaError(409, 'IN_USE', 'Файл используется.')
    const result = await client.query("UPDATE media_assets SET state='deleting' WHERE id=$1 RETURNING revision", [id])
    await recordChange(client, { ...actor, action: 'media.delete', entity: 'media', entityId: id,
      oldRevision: asset.revision, newRevision: result.rows[0].revision, fields: ['state'] })
  })
}
