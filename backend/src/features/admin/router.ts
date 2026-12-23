import { productsRouter } from '../products/router.js'
import { equipmentRouter } from '../equipment/router.js'
import { articlesRouter } from '../articles/router.js'
import { promotionsRouter } from '../promotions/router.js'
import { loyaltyRouter } from '../loyalty/router.js'
import { catalogueRouter } from '../catalogue/router.js'
import { specialistRouter } from '../specialists/router.js'
import type { Media } from '../media/files.js'
import { adminMediaRouter } from '../media/router.js'
import { randomUUID, randomBytes } from 'node:crypto'
import { reviewsRouter } from '../reviews/router.js'
import { branchRouter } from '../contacts/branch-router.js'
import { Router } from 'express'
import { createAdminAuthorizer } from './auth.js'
import type { AdminConfig } from './config.js'
import { worksRouter } from '../works/router.js'

const errors = {
  UNAUTHORIZED: { status: 401, message: 'Откройте панель через Telegram-бота.' },
  EXPIRED: { status: 401, message: 'Откройте панель заново через Telegram-бота.' },
  FORBIDDEN: { status: 403, message: 'Ваш Telegram-аккаунт не имеет доступа к панели.' },
}

export function createAdminRouter(config: AdminConfig, media?: Media) {
  const router = Router()
  const authorize = createAdminAuthorizer(config)
  // Scoped grants let native video controls authenticate Range requests, including embedded Mini Apps.
  const mediaSessions = new Map<string, { authorization: string; path: string; expires: number }>()
  function mediaAuthorization(req: import('express').Request) {
    if (!/^\/v1\/media\/[0-9a-f-]{36}\/playback$/i.test(req.path) || !['GET', 'HEAD'].includes(req.method)) return undefined
    const token = typeof req.query.previewAccess === 'string' ? req.query.previewAccess : undefined
    const session = token && mediaSessions.get(token)
    return session && session.path === req.path && session.expires > Date.now() ? session.authorization : undefined
  }

  router.use((req, res, next) => {
    res.set('Cache-Control', 'no-store')
    if (req.path.startsWith('/v1/')) res.locals.requestId = randomUUID()
    const header = req.get('Authorization') ?? mediaAuthorization(req)
    const authorization = authorize(header)
    if (!authorization.ok) {
      const { code } = authorization
      const { status, message } = errors[code]
      res.status(status).json({ error: { code, message, requestId: res.locals.requestId } })
      return
    }
    res.locals.adminSession = authorization
    res.locals.previewGrant = (path: string) => {
      for (const [token, grant] of mediaSessions) if (grant.expires <= Date.now()) mediaSessions.delete(token)
      if (mediaSessions.size >= 1000) mediaSessions.delete(mediaSessions.keys().next().value!)
      const token = randomBytes(32).toString('hex')
      const expires = Date.now() + Math.min(900, authorization.expiresIn ?? 900) * 1000
      mediaSessions.set(token, { authorization: header!, path, expires })
      return { url: '/api/admin' + path + '?previewAccess=' + token, expiresAt: new Date(expires).toISOString() }
    }
    next()
  })

  router.get('/session', (_req, res) => {
    const { mode, expiresIn } = res.locals.adminSession
    res.json({ mode, expiresIn })
  })

  router.use('/v1/branches', branchRouter(media?.pool, true))
  router.use('/v1/equipment', equipmentRouter(media?.pool, true))
  router.use('/v1/products', productsRouter(media?.pool, true))
  router.use('/v1', specialistRouter(media?.pool, true))
  router.use('/v1/articles', articlesRouter(media?.pool, true))
  router.use('/v1/promotions', promotionsRouter(media?.pool, true))
  router.use('/v1/loyalty', loyaltyRouter(media?.pool, true))
  router.use('/v1', catalogueRouter(media?.pool, true))
  router.use('/v1/media', adminMediaRouter(media))
  router.use('/v1/reviews', reviewsRouter(media?.pool, true))
  router.use('/v1/works', worksRouter(media?.pool, true))

  router.use((_req, res) => {
    res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Маршрут не найден.' } })
  })

  return router
}
