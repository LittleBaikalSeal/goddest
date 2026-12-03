import { json, Router, type ErrorRequestHandler, type Response } from 'express'
import { listContacts } from '../contacts/router.js'
import { enableSource, listReviews, listSources, moderateReview, publishedReviews, saveSource, saveManualReview, deleteReview } from './store.js'
import { assetAt, publicReviewMedia, reviewLimits, stageReviewMedia, removeUnusedMedia } from './media.js'
import { importSource } from './importer.js'
export const publicReviewsRouter = Router()
publicReviewsRouter.use((_req, res, next) => { res.set('Cache-Control', 'no-store'); next() })
publicReviewsRouter.get('/', async (_req, res) => res.set('Cache-Control', 'no-store').json(await publishedReviews()))
export const adminReviewsRouter = Router()
adminReviewsRouter.use(json({ limit: '128kb' }))
adminReviewsRouter.get('/config', (_req, res) => res.json(reviewLimits))
adminReviewsRouter.get('/', async (_req, res) => res.json(await listReviews()))
adminReviewsRouter.get('/sources', async (_req, res) => res.json(await listSources()))
adminReviewsRouter.post('/sources', async (req, res) => {
  const contact = (await listContacts()).find(item => item.id === req.body?.contactId)
  if (!contact) { res.status(400).json({ error: { message: 'Выберите существующий филиал из раздела «Контакты».' } }); return }
  res.status(201).json(await saveSource({ url: req.body.url, contactId: contact.id, branch: contact.address }))
})
adminReviewsRouter.patch('/sources/:id', async (req, res) => {
  if (typeof req.body?.enabled !== 'boolean') { res.sendStatus(400); return }
  res.json(await enableSource(String(req.params.id), req.body.enabled))
})
adminReviewsRouter.post('/sources/:id/import', async (req, res) => res.json(await importSource(String(req.params.id))))
adminReviewsRouter.patch('/:id', async (req, res) => {
  const { status, revision } = req.body ?? {}
  if (!['pending', 'published', 'rejected'].includes(status) || typeof revision !== 'string') { res.status(400).json({ error: { message: 'Укажите статус и текущую версию отзыва.' } }); return }
  res.json(await moderateReview(String(req.params.id), revision, status))
})
function sendMedia(res: Response, media: Awaited<ReturnType<typeof assetAt>>) {
  res.set({ 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Content-Type': media.asset.mime, 'Referrer-Policy': 'no-referrer' })
  return new Promise<void>((resolve, reject) => {
    res.sendFile(media.filename, { root: media.directory, cacheControl: false }, error => error ? reject(error) : resolve())
  })
}
adminReviewsRouter.post('/:id/media/:kind', async (req, res) => {
  req.setTimeout(15 * 60 * 1000, () => req.destroy())
  res.status(201).json(await stageReviewMedia(String(req.params.id), String(req.params.kind), req, req.get('Content-Length')))
})
adminReviewsRouter.get('/:id/media/:asset', async (req, res) => {
  await sendMedia(res, await assetAt(String(req.params.id), String(req.params.asset)))
})
adminReviewsRouter.delete('/:id/media/:asset', async (req, res) => {
  await removeUnusedMedia(String(req.params.id), [String(req.params.asset)], true)
  res.sendStatus(204)
})
adminReviewsRouter.put('/:id', async (req, res) => {
  const previous = (await listReviews()).find(review => review.id === req.params.id)
  const saved = await saveManualReview(String(req.params.id), req.body)
  if (previous) await removeUnusedMedia(saved.id, [...(previous.photos ?? []), ...(previous.video ? [previous.video] : [])].map(asset => asset.id)).catch(reportCleanup)
  res.json(saved)
})
adminReviewsRouter.delete('/:id', async (req, res) => {
  const previous = (await listReviews()).find(review => review.id === req.params.id)
  await deleteReview(String(req.params.id), req.get('If-Match'))
  if (previous?.sourceId === 'manual') await removeUnusedMedia(previous.id, [...(previous.photos ?? []), ...(previous.video ? [previous.video] : [])].map(asset => asset.id)).catch(reportCleanup)
  res.sendStatus(204)
})
publicReviewsRouter.get('/:id/media/:asset', async (req, res) => {
  await sendMedia(res, await publicReviewMedia(String(req.params.id), String(req.params.asset)))
})
function reportCleanup(error: unknown) { console.error('Ошибка очистки медиа отзывов:', (error as NodeJS.ErrnoException)?.code ?? 'UNKNOWN') }
const handleError: ErrorRequestHandler = (error, _req, res, _next) => {
  if (res.headersSent) { _next(error); return }
  const status = [400, 404, 409, 413, 415, 416, 429].includes(error.status) ? error.status : error.code === 'ENOENT' ? 404 : 500
  if (status === 416 && error.headers?.['Content-Range']) res.set('Content-Range', error.headers['Content-Range'])
  if (status === 500) console.error('Ошибка API отзывов:', error?.code ?? 'UNKNOWN')
  res.status(status).json({ error: { message: status === 500 ? 'Не удалось выполнить операцию. Попробуйте ещё раз.' : error.message } })
}
adminReviewsRouter.use(handleError)

publicReviewsRouter.use(handleError)
