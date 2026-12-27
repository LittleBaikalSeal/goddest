import type { PoolClient } from 'pg'
import { execFile } from 'node:child_process'
import { createHash, randomUUID } from 'node:crypto'
import { stat, statfs } from 'node:fs/promises'
import { createReadStream } from 'node:fs'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { transaction } from '../../db/pool.js'
import { schemaReady } from '../../db/schema.js'
import { recordChange } from '../../db/audit.js'
import { failureCode } from './failure.js'
import { log, elapsed, requestContext } from '../../logger.js'
import { maxVideoBytes, MediaError, receive, withTemp, type Media } from './files.js'

const exec = promisify(execFile)
const input = ['-v', 'error', '-max_alloc', '134217728', '-max_pixels', '8294400', '-protocol_whitelist', 'file', '-f', 'mov', '-enable_drefs', '0']
const limits = { maxBuffer: 128 * 1024, killSignal: 'SIGKILL' as const, env: { PATH: process.env.PATH } }

export async function inspectVideo(file: string, signal?: AbortSignal) {
  try {
    const { stdout } = await exec('ffprobe', [...input, '-show_entries',
      'format=duration:format_tags=major_brand:stream=codec_type,codec_name,width,height,channels,duration:stream_side_data=rotation',
      '-of', 'json', file], { ...limits, timeout: 20_000, signal })
    const { streams, format } = JSON.parse(stdout)
    const video = streams.find((s: { codec_type: string }) => s.codec_type === 'video')
    const audio = streams.find((s: { codec_type: string }) => s.codec_type === 'audio')
    const { width, height, codec_name: codec } = video
    const brand = format.tags.major_brand.trim()
    const duration = Math.round(Number(format.duration) * 1000)
    if (Number(video.duration) > 600 || Number(audio?.duration) > 600) throw new Error('Video too long')
    if (!/^(qt|isom|iso[2-9]|mp4[12]|avc1|M4V|dash)$/.test(brand) ||
        streams.length !== (audio ? 2 : 1) || (audio && !(audio.channels > 0 && audio.channels <= 8)) ||
        !['h264', 'hevc', 'av1', 'vp9'].includes(codec) || !(duration > 0 && duration <= 600_000) ||
        !(width > 0 && height > 0 && Math.max(width, height) <= 3840 && Math.min(width, height) <= 2160)) {
      throw new Error('Unsupported video')
    }
    const rotated = video.side_data_list?.some((d: { rotation?: number }) => Math.abs(d.rotation ?? 0) === 90)
    return { width: rotated ? height : width, height: rotated ? width : height, duration,
      mime: brand === 'qt' ? 'video/quicktime' : 'video/mp4' }
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT' || signal?.aborted) throw error
    const invalid = new MediaError(415, 'INVALID_MEDIA', 'Нужно видео MP4/MOV до 10 минут и 3840×2160.')
    invalid.failure = failureCode(error,'FORMAT')
    throw invalid
  }
}

// Allow for source, output, MinIO copies and two concurrent incoming files.
export async function requireVideoSpace(path: string) {
  const { bavail, bsize } = await statfs(path)
  if (bavail * bsize < 4 * 1024 ** 3) {
    throw new MediaError(507, 'VIDEO_DISK_FULL', 'На сервере недостаточно места для видео. Обратитесь к владельцу.')
  }
}

async function convert(media: Media, id: string, source: string, sha: Buffer, signal: AbortSignal, stage:(value:'STORAGE'|'FFMPEG')=>void) {
  await requireVideoSpace(media.tmpDir)
  const { storage, bucket } = media
  return withTemp(media.tmpDir, async dir => {
    const file = join(dir, 'source')
    const output = join(dir, 'playback.mp4')
    stage('STORAGE')
    const stream = await storage.getObject(bucket, source)
    const received = await receive(stream, file, maxVideoBytes).finally(() => stream.destroy())
    if (!received.sha.equals(sha)) throw new Error('Source checksum mismatch')
    stage('FFMPEG')
    const scale = "scale=w='min(iw,if(gt(iw,ih),1920,1080))':h='min(ih,if(gt(iw,ih),1080,1920))':force_original_aspect_ratio=decrease:force_divisible_by=2"
    signal.throwIfAborted()
    await exec('ffmpeg', ['-nostdin', '-xerror', ...input, '-threads', '2', '-i', file,
      '-map', '0:v:0', '-map', '0:a:0?', '-map_metadata', '-1', '-map_chapters', '-1',
      '-vf', scale, '-fpsmax', '60', '-c:v', 'libx264', '-threads', '2', '-pix_fmt', 'yuv420p',
      '-crf', '23', '-maxrate', '6M', '-bufsize', '12M', '-c:a', 'aac', '-ac', '2',
      '-movflags', '+faststart', '-t', '600', '-fs', '536870912', output],
    { ...limits, timeout: 15 * 60_000, signal })
    const bytes = (await stat(output)).size
    if (bytes >= 536870912) throw new Error('Video output limit exceeded')
    const info = await inspectVideo(output, signal)
    const hash = createHash('sha256')
    for await (const chunk of createReadStream(output)) hash.update(chunk)
    const key = 'variants/' + id + '/playback/1.mp4'
    signal.throwIfAborted()
    stage('STORAGE')
    await storage.fPutObject(bucket, key, output, { 'Content-Type': 'video/mp4' })
    return { ...info, bytes, key, sha: hash.digest() }
  })
}

// A session lock also covers overlapping application releases. No transaction spans S3 or FFmpeg.
export async function processVideo(media: Media, signal: AbortSignal) {
  const { pool } = media
  if (!await schemaReady(pool)) return
  const worker = await pool.connect()
  const controller = new AbortController()
  let acquired = false
  const cancel = () => controller.abort()
  worker.on('error', cancel)
  try {
    const { rows: [lock] } = await worker.query('SELECT pg_try_advisory_lock(81020,13) AS acquired')
    if (!lock.acquired) return
    acquired = true
    const { rows: [job] } = await worker.query(`UPDATE media_assets SET worker_pid=pg_backend_pid(),error_code=NULL
      WHERE id=(SELECT id FROM media_assets
        WHERE state='processing' AND kind='video' AND requested_profiles=ARRAY['playback']
          AND upload_expires_at IS NULL AND next_attempt_at<=now() ORDER BY next_attempt_at,id LIMIT 1 FOR UPDATE)
      RETURNING id,revision,object_key,sha256,attempts,bytes,mime`)
    if (!job) return
    return await requestContext.run(randomUUID(), () =>
      processJob(worker, media, job, AbortSignal.any([signal,controller.signal])))
  } finally {
    worker.off('error', cancel)
    try { if (acquired) await worker.query('SELECT pg_advisory_unlock(81020,13)') }
    catch { controller.abort() }
    worker.release(controller.signal.aborted)
  }
}

async function processJob(worker: PoolClient, media: Media, job: { id: string; revision: string; object_key: string; sha256: Buffer; attempts:number; bytes:string; mime:string }, signal: AbortSignal) {
  const { id, revision } = job
  const audit = { actor: 'system' as const, requestId: requestContext.getStore()!, entity: 'media', entityId: id,
    oldRevision: revision, fields: ['state'] }
  const start = performance.now()
  const fields = {assetId:id,attempt:job.attempts+1}
  let stage: Parameters<typeof failureCode>[1] = 'UNKNOWN'
  log('info','video.started',{...fields,bytes:Number(job.bytes),mime:job.mime})
  try {
    const video = await convert(media,id,job.object_key,job.sha256,signal,value=>{ stage=value })
    stage = 'DATABASE'
    const completed = await transaction(worker, async client => {
      const row = await client.query("SELECT FROM media_assets WHERE id=$1 AND revision=$2 AND state='processing' FOR UPDATE", [id, revision])
      if (!row.rowCount) return
      await client.query(`INSERT INTO media_variants(asset_id,profile,recipe,object_key,mime,bytes,sha256,width,height,duration_ms)
        VALUES ($1,'playback',1,$2,'video/mp4',$3,$4,$5,$6,$7)`,
      [id, video.key, video.bytes, video.sha, video.width, video.height, video.duration])
      const result = await client.query(`UPDATE media_assets SET state='ready',worker_pid=NULL,error_code=NULL WHERE id=$1 RETURNING revision`, [id])
      await recordChange(client, { ...audit, action: 'media.ready', newRevision: result.rows[0].revision })
      return true
    })
    log('info',completed ? 'video.completed' : 'video.interrupted',{...fields,bytes:video.bytes,durationMs:elapsed(start)})
  } catch (error) {
    const details = {...fields,code:failureCode(error,stage),durationMs:elapsed(start)}
    if (signal.aborted) { log('warn','video.interrupted',details); return }
    const state = await transaction(worker, async client => {
      const result = await client.query(`UPDATE media_assets SET attempts=attempts+1,worker_pid=NULL,
        state=CASE WHEN attempts>=2 THEN 'failed' ELSE state END,
        next_attempt_at=now()+interval '5 minutes',error_code=$3
        WHERE id=$1 AND revision=$2 AND state='processing' RETURNING revision,state`, [id, revision, error instanceof MediaError && error.status === 507 ? error.code : 'VIDEO_PROCESSING_FAILED'])
      if (result.rows[0]?.state === 'failed') {
        await recordChange(client, { ...audit, action: 'media.failed', newRevision: result.rows[0].revision })
      }
      return result.rows[0]?.state
    })
    if (state === 'failed') log('error','video.failed',details)
    else if (state === 'processing') log('warn','video.retry',{...details,retryMs:300000})
    else log('warn','video.interrupted',details)
  }
  return true
}
