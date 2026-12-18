import { chromium } from 'playwright'
import type { ReviewSource } from '../../../../shared/reviews.js'
import { importReviews, listSources, sourceResult } from './store.js'
import { parseReviews, sourceLocation } from './parser.js'
let busy = false
export async function importSource(id: string) {
  if (busy) throw Object.assign(new Error('Импорт уже идёт. Дождитесь его завершения.'), { status: 409 })
  busy = true
  try {
    const source = (await listSources()).find(item => item.id === id)
    if (!source || !source.enabled) throw new Error('Источник не найден или выключен.')
    if (source.lastAttempt && Date.now() - Date.parse(source.lastAttempt) < 60_000) throw Object.assign(new Error('Повторный импорт доступен через минуту.'), { status: 429 })
    await sourceResult(id, { lastAttempt: new Date().toISOString(), error: '' })
    const result = await importReviews(source, await fetchReviews(source))
    await sourceResult(id, { lastSuccess: new Date().toISOString(), error: '', imported: result.received })
    return result
  } catch (error) {
    await sourceResult(id, { error: (error instanceof Error ? error.message : 'Ошибка импорта.').slice(0, 1000) })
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
export function startReviewImports(hours = Number(process.env.REVIEWS_IMPORT_HOURS ?? 0)) {
  if (hours === 0) return () => {}
  // Node clamps overflowing intervals to 1 ms.
  if (!Number.isFinite(hours) || hours < 0 || hours * 3_600_000 > 2 ** 31 - 1) {
    throw new Error('Проверьте REVIEWS_IMPORT_HOURS')
  }
  let stopped = false
  let active: Promise<void> | undefined
  const run = async () => {
    for (const source of await listSources()) {
      if (stopped) return
      if (!source.enabled) continue
      await importSource(source.id).catch(error => console.warn(`Reviews ${source.id}:`, error instanceof Error ? error.message : 'import failed'))
    }
  }
  const timer = setInterval(() => {
    active ??= run().catch(() => console.error('Ошибка импорта отзывов')).finally(() => { active = undefined })
  }, Math.max(1, hours) * 3_600_000)
  timer.unref()
  return () => { stopped = true; clearInterval(timer); return active }
}
