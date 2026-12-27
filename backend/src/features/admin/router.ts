import { historyRouter } from './history.js'
import { productsRouter } from '../products/router.js'
import { equipmentRouter } from '../equipment/router.js'
import { articlesRouter } from '../articles/router.js'
import { promotionsRouter } from '../promotions/router.js'
import { loyaltyRouter } from '../loyalty/router.js'
import { catalogueRouter } from '../catalogue/router.js'
import { specialistRouter } from '../specialists/router.js'
import type { Media } from '../media/files.js'
import { adminMediaRouter } from '../media/router.js'
import { createHash, randomBytes } from 'node:crypto'
import { reviewsRouter } from '../reviews/router.js'
import { branchRouter } from '../contacts/branch-router.js'
import { Router } from 'express'
import { employeeName } from '../../db/history.js'
import { log } from '../../logger.js'
import { roleFor } from './access.js'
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
  const authorize = createAdminAuthorizer(config, async (id, issued) => {
    if (config.mode !== 'telegram' || !media) return null
    return roleFor(media.pool, config.ownerIds, id, issued)
  })
  const started = new Map<string,number>()
  const requests = new Map<string, { until: number; count: number }>()
  // Scoped grants let native video controls authenticate Range requests, including embedded Mini Apps.
  const mediaSessions = new Map<string, { authorization: string; path: string; expires: number }>()
  function mediaAuthorization(req: import('express').Request) {
    if (!/^\/v1\/media\/[0-9a-f-]{36}\/playback$/i.test(req.path) || !['GET', 'HEAD'].includes(req.method)) return undefined
    const token = typeof req.query.previewAccess === 'string' ? req.query.previewAccess : undefined
    const session = token && mediaSessions.get(token)
    return session && session.path === req.path && session.expires > Date.now() ? session.authorization : undefined
  }

  router.use(async (req, res, next) => {
    res.set('Cache-Control', 'no-store')
    const header = req.get('Authorization') ?? mediaAuthorization(req)
    const now = Date.now()
    const ip = req.ip ?? 'unknown'
    for (const [key, entry] of requests) if (entry.until <= now) requests.delete(key)
    const budget = requests.get(ip) ?? { until: now + 60_000, count: 0 }
    requests.set(ip, budget)
    // Browsers may request hundreds of thumbnails from the same clinic IP.
    if (++budget.count > 1200) {
      res.set('Retry-After','60').status(429).json({ error: { code: 'BUSY', requestId: res.locals.requestId, message: 'Повторите через минуту.' } })
      return
    }
    let name = ''
    const authorization = await authorize(header,undefined,value=>{ name=value }).catch(() => null)
    if (!authorization) {
      log('error','auth.failed',{code:'DEPENDENCY_UNAVAILABLE'})
      res.status(503).json({ error: { code: 'DEPENDENCY_UNAVAILABLE', requestId: res.locals.requestId, message: 'Не удалось проверить доступ.' } })
      return
    }
    if (!authorization.ok) {
      const { code } = authorization
      log('warn',code === 'EXPIRED' ? 'auth.expired' : 'auth.denied',{code})
      const { status, message } = errors[code]
      res.status(status).json({ error: { code, message, requestId: res.locals.requestId } })
      return
    }
    if (req.path === '/session' && req.method === 'GET') {
      const key = createHash('sha256').update(header!).digest('hex')
      for (const [key,until] of started) if (until <= now) started.delete(key)
      if (!started.has(key)) {
        if (started.size >= 2000) started.delete(started.keys().next().value!)
        started.set(key,now+(authorization.expiresIn ?? 3600)*1000)
        log('info','auth.started',{mode:authorization.mode})
      }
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
    employeeName.run(name,next)
  })

  router.get('/session', (_req, res) => {
    const { mode, expiresIn, role } = res.locals.adminSession
    res.json({ mode, expiresIn, role })
  })

  router.use('/v1/history', historyRouter(media?.pool))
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
    res.status(404).json({ error: { code: 'NOT_FOUND', requestId: res.locals.requestId, message: 'Маршрут не найден.' } })
  })

  return router
}
