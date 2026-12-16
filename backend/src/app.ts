import { createBookingRouter, createBookingSender } from './features/booking/router.js'
import { publicReviewsRouter } from './features/reviews/router.js'
import { contactsRouter } from './features/contacts/router.js'

import express from 'express'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { AdminConfig } from './features/admin/config.js'
import { createAdminRouter } from './features/admin/router.js'
import { publicWorksRouter } from './features/works/router.js'

const frontendDist = fileURLToPath(new URL('../../frontend/dist/', import.meta.url))

export function createApp(adminConfig: AdminConfig) {
  const app = express()

  const bookingOrigins = adminConfig.mode === 'telegram' && adminConfig.miniAppUrl ? [new URL(adminConfig.miniAppUrl).origin] : []
  if (process.env.NODE_ENV !== 'production') bookingOrigins.push('http://localhost:5173', 'http://127.0.0.1:5173')
  app.use('/api/booking', createBookingRouter(createBookingSender(adminConfig), bookingOrigins))
  app.use('/api/admin', createAdminRouter(adminConfig))
  app.use('/api/contacts', contactsRouter)
  app.use('/api/reviews', publicReviewsRouter)
  app.use('/api/works', publicWorksRouter)
  app.use(express.json())

  app.get('/health', (_req, res) => {
    res.json({ status: 'ok' })
  })

  if (adminConfig.mode === 'telegram') {
    app.use(express.static(frontendDist))
    app.get(/^\/(?:works|specialists|prices|promotions(?:\/[a-z-]+)?|about|reviews|contacts|jobs|loyalty|legal|services\/[a-z-]+)\/?$/, (_req, res) => {
      res.sendFile(join(frontendDist, 'index.html'))
    })
  }
  return app
}
