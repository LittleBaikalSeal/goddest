import { warnOnce } from '../../logger.js'
import { telegramClient } from '../telegram/proxy.js'
import { createHash } from 'node:crypto'
import { Router, json } from 'express'
import { Api } from 'grammy'
import type { AdminConfig } from '../admin/config.js'

export function createBookingSender(config: AdminConfig, transport?: Pick<Api, 'sendMessage'>) {
  const api = config.mode === 'telegram' ? transport ?? new Api(config.botToken, { ...telegramClient(), timeoutSeconds: 10 }) : undefined
  return async (message: string) => {
    if (config.mode !== 'telegram' || !api) throw new Error('Booking delivery unavailable')
    const results = await Promise.allSettled([...config.ownerIds].map(id => api.sendMessage(id, message)))
    if (results.some(result => result.status === 'rejected')) warnOnce('telegram.delivery_failed')
    if (!results.some(result => result.status === 'fulfilled')) throw new Error('Booking delivery unavailable')
  }
}

type Booking = { requestId: string; name: string; phone: string; comment: string }
function parseBooking(body: unknown): Booking | undefined {
  if (!body || typeof body !== 'object') return
  const value = body as Record<string, unknown>
  if (typeof value.requestId !== 'string' || !/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(value.requestId)) return
  if (typeof value.name !== 'string' || typeof value.phone !== 'string' || typeof value.comment !== 'string') return
  const name = value.name.trim(), digits = value.phone.replace(/\D/g, ''), comment = value.comment.trim()
  if (!name || name.length > 100 || /[\r\n\x00-\x1f]/.test(name) || comment.length > 2000 || value.phone.length > 25) return
  if (!/^\d{10}$/.test(digits) && !/^[78]\d{10}$/.test(digits)) return
  if (value.consent !== true || value.privacy !== true) return
  return { requestId: value.requestId, name, phone: '+7' + digits.slice(-10), comment }
}

export function createBookingRouter(notify: (message: string) => Promise<void>, allowedOrigins: string[] = []) {
  const router = Router()
  const recent = new Map<string, { hash: string; at: number; phone: string; delivery: Promise<void> }>()
  let windowStart = Date.now(), attempts = 0
  router.use(json({ limit: '12kb' }))
  router.post('/', async (req, res) => {
    const origin = req.get('Origin')
    if (origin && URL.parse(origin)?.host !== req.get('Host') && !allowedOrigins.includes(origin)) { res.sendStatus(403); return }
    const booking = parseBooking(req.body)
    if (!booking) { res.status(422).json({ error: { message: 'Проверьте имя, номер телефона и оба согласия.' } }); return }
    const now = Date.now()
    for (const [id, entry] of recent) if (now - entry.at > 15 * 60_000) recent.delete(id)
    const { requestId, ...content } = booking
    const hash = createHash('sha256').update(JSON.stringify(content)).digest('hex')
    const previous = recent.get(requestId)
    if (previous && previous.hash !== hash) { res.status(409).json({ error: { message: 'Данные заявки изменились. Повторите отправку.' } }); return }
    if (!previous) {
      if (now - windowStart >= 60_000) { windowStart = now; attempts = 0 }
      if (attempts >= 10 || [...recent.values()].some(entry => entry.phone === booking.phone && now - entry.at < 60_000)) {
        res.set('Retry-After', '60').status(429).json({ error: { message: 'Заявка уже отправляется или была отправлена. Попробуйте через минуту.' } }); return
      }
      attempts++
      const message = ['Новая заявка с сайта «Богиня»', '', `Имя: ${booking.name}`, `Телефон: ${booking.phone}`,
        `Комментарий: ${booking.comment || '—'}`, '', 'Согласие на обработку персональных данных: да', 'Ознакомление с политикой конфиденциальности: да', `Заявка: ${requestId}`].join('\n')
      const delivery = Promise.resolve().then(() => notify(message))
      recent.set(requestId, { hash, at: now, phone: booking.phone, delivery })
    }
    try {
      await recent.get(requestId)!.delivery
      res.json({ ok: true })
    } catch {
      recent.delete(requestId)
      res.status(503).json({ error: { message: 'Не удалось отправить заявку. Попробуйте позже или позвоните нам.' } })
    }
  })
  return router
}
