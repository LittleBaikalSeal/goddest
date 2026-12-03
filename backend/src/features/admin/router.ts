import { randomBytes } from 'node:crypto'
import { assetAt } from '../reviews/media.js'
import { adminReviewsRouter } from '../reviews/router.js'
import { adminContactsRouter } from '../contacts/router.js'
import { Router } from 'express'
import { createAdminAuthorizer } from './auth.js'
import type { AdminConfig } from './config.js'
import { adminWorksRouter } from '../works/router.js'

const errors = {
  UNAUTHORIZED: { status: 401, message: 'Откройте панель через Telegram-бота.' },
  EXPIRED: { status: 401, message: 'Откройте панель заново через Telegram-бота.' },
  FORBIDDEN: { status: 403, message: 'Ваш Telegram-аккаунт не имеет доступа к панели.' },
}

export function createAdminRouter(config: AdminConfig) {
  const router = Router()
  const authorize = createAdminAuthorizer(config)
  // Scoped grants let native video controls authenticate Range requests, including embedded Mini Apps.
  const mediaSessions = new Map<string, { authorization: string; path: string; expires: number }>()
  const mediaPath = /^\/reviews\/[0-9a-f-]{36}\/media\/([0-9a-f-]{36})$/
  function mediaAuthorization(req: import('express').Request) {
    const match = mediaPath.exec(req.path)
    if (!match || !['GET', 'HEAD'].includes(req.method)) return undefined
    const token = typeof req.query.previewAccess === 'string' ? req.query.previewAccess : undefined
    const session = token && mediaSessions.get(token)
    return session && session.path === req.path && session.expires > Date.now() ? session.authorization : undefined
  }

  router.use((req, res, next) => {
    res.set('Cache-Control', 'no-store')
    const header = req.get('Authorization') ?? mediaAuthorization(req)
    const authorization = authorize(header)
    if (!authorization.ok) {
      const { code } = authorization
      const { status, message } = errors[code]
      res.status(status).json({ error: { code, message } })
      return
    }
    res.locals.adminSession = authorization
    res.locals.adminAuthorization = header
    next()
  })

  router.get('/session', (_req, res) => {
    const { mode, expiresIn } = res.locals.adminSession
    res.json({ mode, expiresIn })
  })

  router.post('/reviews/:id/media/:asset/access', async (req, res) => {
    try {
      await assetAt(String(req.params.id), String(req.params.asset))
      const path = req.path.replace(/\/access$/, '')
      for (const [token, grant] of mediaSessions) if (grant.expires <= Date.now()) mediaSessions.delete(token)
      if (mediaSessions.size >= 1000) mediaSessions.delete(mediaSessions.keys().next().value!)
      const token = randomBytes(32).toString('hex')
      mediaSessions.set(token, { authorization: res.locals.adminAuthorization, path, expires: Date.now() + 15 * 60 * 1000 })
      res.json({ url: '/api/admin' + path + '?previewAccess=' + token })
    } catch (error) {
      const status = (error as { status?: number }).status === 404 ? 404 : 500
      res.status(status).json({ error: { message: status === 404 ? 'Медиафайл не найден.' : 'Не удалось открыть медиафайл.' } })
    }
  })
  router.use('/reviews', adminReviewsRouter)
  router.use('/contacts', adminContactsRouter)
  router.use('/works', adminWorksRouter)

  router.use((_req, res) => {
    res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Маршрут не найден.' } })
  })

  return router
}
