import { randomUUID } from 'node:crypto'
import { Router, type ErrorRequestHandler, type Response } from 'express'
import { z } from 'zod'
import { logger } from '../../logger.js'
import { privateFile, publicFile } from './delivery.js'
import { MediaError, type Media } from './files.js'
import { pendingVideos, retryVideo, videoPhase } from './video-jobs.js'
import { editorKey, missing, remove, upload, type Actor } from './uploads.js'

const handleError: ErrorRequestHandler = (error, req, res, _next) => {
  if (res.destroyed || res.headersSent) { res.destroy(); return }
  const requestId = res.locals.requestId
  if (!(error instanceof MediaError)) logger.error({ requestId }, 'Ошибка операции с медиа')
  const { status, code, message, currentRevision } = error instanceof MediaError ? error :
    new MediaError(503, 'DEPENDENCY_UNAVAILABLE', 'Операция временно недоступна.')
  for (const header of ['Content-Length', 'Content-Range', 'Content-Disposition', 'Content-Type', 'ETag']) res.removeHeader(header)
  if (!req.complete) res.set('Connection', 'close')
  res.set('Cache-Control', 'no-store').status(status).json({ error: { code, message, requestId, currentRevision } })
}

function routes(media?: Media) {
  const router = Router()
  router.use((_req, res, next) => {
    res.locals.requestId ??= randomUUID()
    res.set('Cache-Control', 'private, no-store')
    if (!media) throw new MediaError(503, 'DEPENDENCY_UNAVAILABLE', 'Хранилище не настроено.')
    next()
  })
  for (const name of ['id', 'ownerId']) {
    router.param(name, (_req, _res, next, value) => next(z.uuid().safeParse(value).success ? undefined : missing()))
  }
  return router
}

export function publicMediaRouter(media?: Media) {
  const router = routes(media)
  router.get('/:owner/:ownerId/:id/:profile/:recipe.:ext', (req, res) => publicFile(media!, req, res))
  return router.use(handleError)
}

function actor(res: Response): Actor {
  const { mode, telegramId } = res.locals.adminSession
  return { actor: mode, telegramId: telegramId?.toString(), requestId: res.locals.requestId }
}

export function adminMediaRouter(media?: Media) {
  const router = routes(media)
  let active = 0
  const recent = new Map<string, number[]>()
  router.post('/', async (req, res) => {
    const user = actor(res)
    const now = Date.now()
    const keys = ['admin:' + (user.telegramId ?? 'development'), 'ip:' + req.ip]
    for (const [key, times] of recent) {
      while (times.length && times[0] <= now - 60_000) times.shift()
      if (!times.length) recent.delete(key)
    }
    if (active >= 2 || keys.some(key => (recent.get(key)?.length ?? 0) >= 30)) {
      res.set('Retry-After', '5')
      throw new MediaError(429, 'BUSY', 'Повторите загрузку позже.')
    }
    for (const key of keys) recent.set(key, [...recent.get(key) ?? [], now])
    active++
    try {
      const result = await upload(media!, req, user)
      if (result.state === 'processing') media!.onVideoQueued?.()
      res.set('ETag', '"' + result.revision + '"').status(result.state === 'ready' ? 201 : 202).json(result)
    } finally { active-- }
  })
  router.get('/video-jobs', async (req, res) => {
    const editor = editorKey.safeParse(req.query.editor)
    if (!editor.success) throw new MediaError(422,'VALIDATION_FAILED','Проверьте раздел видео.')
    res.json({ items: await pendingVideos(media!.pool, editor.data, actor(res)) })
  })
  router.post('/:id/retry', async (req, res) => {
    const next = await retryVideo(media!.pool, String(req.params.id), req.get('If-Match'), actor(res))
    media!.onVideoQueued?.()
    res.status(202).json(next)
  })
  router.get('/:id', async (req, res) => {
    const { rows: [file] } = await media!.pool.query(`SELECT id AS "assetId",revision,kind,state,${videoPhase} AS phase,original_name AS "originalName",
      mime,bytes::float8 AS bytes,width,height,duration_ms::float8 AS "durationMs",error_code AS "errorCode",
      ARRAY(SELECT profile FROM media_variants WHERE asset_id=a.id ORDER BY profile) AS variants
      FROM media_assets a WHERE id=$1 AND uploader_id IS NOT DISTINCT FROM $2 AND state NOT IN ('uploading','deleting')`,
    [req.params.id, actor(res).telegramId])
    if (!file) throw missing()
    res.set('ETag', '"' + file.revision + '"').json(file)
  })
  router.delete('/:id', async (req, res) => {
    await remove(media!, String(req.params.id), actor(res), req.get('If-Match'))
    res.status(204).end()
  })
  router.post('/:id/access', async (req, res) => {
    const result = await media!.pool.query(`SELECT FROM media_assets a JOIN media_variants v ON a.id=v.asset_id
      WHERE a.id=$1 AND (a.uploader_id IS NOT DISTINCT FROM $2 OR
        EXISTS (SELECT FROM videos WHERE asset_id=a.id) OR EXISTS (SELECT FROM review_media WHERE asset_id=a.id AND kind='video'))
        AND a.state='ready' AND v.profile='playback' AND v.recipe=1`,
    [req.params.id, actor(res).telegramId])
    if (!result.rowCount) throw missing()
    res.json(res.locals.previewGrant('/v1/media/' + req.params.id + '/playback'))
  })
  router.get('/:id/:profile', (req, res) => privateFile(media!, req, res, actor(res)))
  return router.use(handleError)
}
