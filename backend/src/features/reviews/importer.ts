import type { Actor } from '../media/uploads.js'
import { log } from '../../logger.js'
import { chromium } from 'playwright'
import type { ReviewSource } from '../../../../shared/reviews.js'
import { importReviews, listSources, sourceResult } from './sources.js'
import type { Pool } from 'pg'
import { ContentError } from '../../content-errors.js'
import { parseReviews, sourceLocation } from './parser.js'
let busy = false
export async function importSource(pool: Pool, id: string, actor?:Actor) {
  if (busy) throw new ContentError(409,'BUSY','Импорт уже идёт. Дождитесь его завершения.')
  busy = true
  try {
    const source = (await listSources(pool)).find(item => item.id === id)
    if (!source || !source.enabled) throw new ContentError(404,'NOT_FOUND','Источник не найден или выключен.')
    if (source.lastAttempt && Date.now() - Date.parse(source.lastAttempt) < 60_000) throw new ContentError(429,'BUSY','Повторный импорт доступен через минуту.')
    await sourceResult(pool, id, { lastAttempt: new Date().toISOString(), error: '' })
    const result = await importReviews(pool, source, await fetchReviews(source), actor)
    await sourceResult(pool, id, { lastSuccess: new Date().toISOString(), error: '', imported: result.received })
    return result
  } catch (error) {
    await sourceResult(pool, id, { error: (error instanceof Error ? error.message : 'Ошибка импорта.').slice(0, 1000) })
    throw error
  } finally { busy = false }
}
export async function fetchReviews(source: ReviewSource) {
  const location = sourceLocation(source.url)
  const browser = await chromium.launch({ headless: true, ...(process.env.REVIEWS_CHROMIUM_PATH ? { executablePath: process.env.REVIEWS_CHROMIUM_PATH } : {}) }).catch(error => {
    if (error instanceof Error && error.message.includes("Executable doesn't exist")) throw new Error('Для импорта установите Chromium: в папке backend выполните npm run reviews:browser.')
    throw error
  })
  try {
    const context = await browser.newContext({ locale: 'ru-RU' })
    // Public pages only; no authenticated browser profile or internal network access.
    await context.route('**/*', route => {
      const request = route.request(), url = URL.parse(request.url())
      const allowed = url?.protocol === 'https:' && /(?:^|\.)(?:yandex\.(?:ru|com)|yastatic\.net|yandex\.net|2gis\.(?:ru|com)|sber\.ru)$/.test(url.hostname)
      if (!allowed || ['media', 'font', 'image'].includes(request.resourceType()) || !['GET', 'HEAD'].includes(request.method())) return route.abort()
      return route.continue()
    })
    const page = await context.newPage()
    const response = await page.goto(location.url, { waitUntil: 'domcontentloaded', timeout: 45_000 })
    if (response && response.status() >= 400) throw new Error(`Источник вернул HTTP ${response.status()}. Сохранённые отзывы не изменены.`)
    const selector = source.provider === 'yandex' ? '.business-review-view, [itemprop="review"]' : '._1rowqpjv, [itemprop="review"]'
    await page.locator(selector).first().waitFor({ timeout: 20_000 }).catch(() => {})
    // shortcut: import the public page's first loaded batch; add pagination for a full historical archive.
    return parseReviews(await page.content(), source.provider)
  } finally { await browser.close() }
}
export function startReviewImports(pool: Pool, hours = Number(process.env.REVIEWS_IMPORT_HOURS ?? 0)) {
  if (hours === 0) return () => {}
  // Node clamps overflowing intervals to 1 ms.
  if (!Number.isFinite(hours) || hours < 0 || hours * 3_600_000 > 2 ** 31 - 1) {
    throw new Error('Проверьте REVIEWS_IMPORT_HOURS')
  }
  let stopped = false
  let active: Promise<void> | undefined
  const run = async () => {
    for (const source of await listSources(pool)) {
      if (stopped) return
      if (!source.enabled) continue
      await importSource(pool, source.id).catch(() => log('warn','reviews.import_failed'))
    }
  }
  const timer = setInterval(() => {
    active ??= run().catch(() => log('error','reviews.import_failed')).finally(() => { active = undefined })
  }, Math.max(1, hours) * 3_600_000)
  timer.unref()
  return () => { stopped = true; clearInterval(timer); return active }
}
