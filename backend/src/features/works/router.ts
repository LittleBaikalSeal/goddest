import { json, raw, Router, type ErrorRequestHandler, type Response } from 'express'
import { maxImageBytes } from './images.js'
import { adminMedia, deleteWork, listAdminWorks, listPublishedWorks, publishedMedia, saveWork, stagePhoto } from './store.js'
import { WorkError, type Side, type Work } from './types.js'

function sendMedia(res: Response, file: { directory: string; filename: string }) {
  res.set('X-Content-Type-Options', 'nosniff')
  res.set('Cache-Control', 'no-store')
  return new Promise<void>((resolve, reject) => {
    res.sendFile(file.filename, { root: file.directory, cacheControl: false }, (error) => {
      if (error) reject(error)
      else resolve()
    })
  })
}

const errors: ErrorRequestHandler = (error, _req, res, next) => {
  if (res.headersSent) return next(error)
  if (error instanceof WorkError) {
    res.status(error.status).json({ error: { code: error.code, message: error.message } })
  } else if (error.status === 413) {
    res.status(413).json({ error: { code: 'FILE_TOO_LARGE', message: 'Фото должно быть не больше 15 МБ.' } })
  } else if (error.status === 415 || error.status === 400) {
    res.status(error.status).json({ error: { code: 'INVALID_BODY', message: 'Не удалось прочитать данные запроса.' } })
  } else if (error.status === 404 || error.code === 'ENOENT') {
    res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Работа или фотография не найдена.' } })
  } else {
    console.error('Ошибка API работ:', error?.code ?? 'UNKNOWN')
    res.status(500).json({ error: { code: 'STORAGE_ERROR', message: 'Не удалось выполнить операцию. Попробуйте ещё раз.' } })
  }
}

export const adminWorksRouter = Router()

adminWorksRouter.get('/', async (_req, res) => {
  res.json(await listAdminWorks())
})

adminWorksRouter.post('/:id/media', raw({ type: () => true, inflate: false, limit: maxImageBytes }), async (req, res) => {
  if (!Buffer.isBuffer(req.body)) throw new WorkError(400, 'INVALID_IMAGE', 'Выберите фотографию.')
  res.status(201).json(await stagePhoto(req.params.id, req.body))
})

adminWorksRouter.get('/:id/media/:asset/:variant', async (req, res) => {
  await sendMedia(res, await adminMedia(req.params.id, req.params.asset, req.params.variant))
})

adminWorksRouter.put('/:id', json({ limit: '32kb' }), async (req, res) => {
  res.json(await saveWork(req.params.id, req.body))
})

adminWorksRouter.delete('/:id', async (req, res) => {
  await deleteWork(req.params.id, req.get('If-Match'))
  res.sendStatus(204)
})

adminWorksRouter.use(errors)

export const publicWorksRouter = Router()
publicWorksRouter.use((_req, res, next) => {
  res.set('Cache-Control', 'no-store')
  next()
})

function toPublicPhoto(work: Work, side: Side) {
  const { asset, transform } = work[side]
  return {
    src: `/api/works/${work.id}/${side}/${asset.id}.webp`,
    width: asset.width, height: asset.height, transform,
  }
}

publicWorksRouter.get('/', async (_req, res) => {
  res.json((await listPublishedWorks()).map((work) => ({
    id: work.id, title: work.title, service: work.service, category: work.category, description: work.description,
    before: toPublicPhoto(work, 'before'), after: toPublicPhoto(work, 'after'),
  })))
})

publicWorksRouter.get('/:id/:side/:asset.webp', async (req, res) => {
  await sendMedia(res, await publishedMedia(req.params.id, req.params.side, req.params.asset))
})

publicWorksRouter.use(errors)
