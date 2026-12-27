import { httpLog, lastError } from './http-log.js'
import { productsRouter } from './features/products/router.js'
import { equipmentRouter } from './features/equipment/router.js'
import { articlesRouter } from './features/articles/router.js'
import { promotionsRouter } from './features/promotions/router.js'
import { loyaltyRouter } from './features/loyalty/router.js'
import { catalogueRouter } from './features/catalogue/router.js'
import { specialistRouter } from './features/specialists/router.js'
import type { Media } from './features/media/files.js'
import { publicMediaRouter } from './features/media/router.js'
import { detailPattern, pagePattern } from '../../shared/site-routes.mjs'
import { createBookingRouter, createBookingSender } from './features/booking/router.js'
import { reviewsRouter } from './features/reviews/router.js'
import { branchRouter } from './features/contacts/branch-router.js'

import express from 'express'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { AdminConfig } from './features/admin/config.js'
import { createAdminRouter } from './features/admin/router.js'
import { worksRouter } from './features/works/router.js'

const defaultFrontendDist = fileURLToPath(new URL('../../frontend/dist/', import.meta.url))

export function createApp(adminConfig: AdminConfig | { mode: 'public' }, frontendDist = defaultFrontendDist, ready: () => Promise<boolean> = async () => false, media?: Media) {
  const app = express()
  app.use(httpLog())
  const staging = process.env.DEPLOYMENT === 'staging'
  if (staging) app.set('trust proxy', 1)

  if (adminConfig.mode !== 'public') {
    const bookingOrigins = adminConfig.mode === 'telegram' && adminConfig.miniAppUrl ? [new URL(adminConfig.miniAppUrl).origin] : []
    if (process.env.NODE_ENV !== 'production') bookingOrigins.push('http://localhost:5173', 'http://127.0.0.1:5173')
    if (!staging) app.use('/api/booking', createBookingRouter(createBookingSender(adminConfig), bookingOrigins))
    app.use('/api/admin', createAdminRouter(adminConfig, media))
  }
  app.use('/api/v1/branches', branchRouter(media?.pool, false))
  app.use('/api/v1/equipment', equipmentRouter(media?.pool, false))
  app.use('/api/v1/products', productsRouter(media?.pool, false))
  app.use('/api/v1', specialistRouter(media?.pool, false))
  app.use('/api/v1/articles', articlesRouter(media?.pool, false))
  app.use('/api/v1/promotions', promotionsRouter(media?.pool, false))
  app.use('/api/v1/loyalty', loyaltyRouter(media?.pool, false))
  app.use('/api/v1', catalogueRouter(media?.pool, false))
  app.use('/api/v1/media', publicMediaRouter(media))
  app.use('/api/v1/reviews', reviewsRouter(media?.pool, false))
  app.use('/api/v1/works', worksRouter(media?.pool, false))
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Маршрут не найден.' } })
  })

  app.get('/health', (_req, res) => {
    res.json({ status: 'ok' })
  })

  app.get('/ready', async (_req, res) => {
    const available = await ready().catch(() => false)
    res.set('Cache-Control', 'no-store').status(available ? 200 : 503)
      .json({ status: available ? 'ready' : 'unavailable' })
  })

  if (adminConfig.mode !== 'development') {
    if (adminConfig.mode === 'public') {
      app.use('/assets', express.static(join(frontendDist, 'assets')))
      app.use('/fonts', express.static(join(frontendDist, 'fonts')))
      app.get(['/', '/index.html'], (_req, res) => res.sendFile(join(frontendDist, 'index.html')))
    } else {
      app.use(express.static(frontendDist))
    }
    app.get([pagePattern, detailPattern], (_req, res) => {
      res.sendFile(join(frontendDist, 'index.html'))
    })
  }
  app.use(lastError)
  return app
}
