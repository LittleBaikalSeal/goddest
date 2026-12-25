// Run after npm run build. CSS minification can change prefixed backdrop properties.
import { chromium } from 'playwright'
import { fileURLToPath } from 'node:url'
import { checkGlass, checkWorkContrast } from './check-blur.mjs'

const origin = 'http://127.0.0.1'
const browser = await chromium.launch()
const category = { id: 'group', title: 'Группа' }
const photo = '/fixture.svg'
const work = { id: 'test', title: 'Работа', categoryId: category.id, category: category.title, before: photo, after: photo }

try {
  const page = await browser.newPage({ reducedMotion: 'reduce', serviceWorkers: 'block' })
  page.setDefaultTimeout(8000)
  await page.route('**/*', route => {
    const url = new URL(route.request().url())
    if (url.origin !== origin || route.request().method() !== 'GET') return route.abort()
    if (url.pathname === photo) return route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100"/>' })
    if (url.pathname === '/api/v1/works') return route.fulfill({ json: { items: [work] } })
    if (url.pathname === '/api/v1/catalogue') return route.fulfill({ json: { services: [], 'service-categories': [category] } })
    if (url.pathname.startsWith('/api/')) return route.fulfill({ json: { items: [], pinned: null, total: 0 } })
    const file = route.request().isNavigationRequest() ? '/index.html' : url.pathname
    return route.fulfill({ path: fileURLToPath(new URL('../dist' + file, import.meta.url)) })
  })
  for (const width of [390, 1920]) {
    await page.setViewportSize({ width, height: 1080 })
    for (const path of ['/', '/works']) {
      await page.goto(origin + path)
      const card = page.locator('.before-after:has(input)')
      await card.waitFor()
      await page.evaluate(() => document.fonts.ready)
      const handle = width === 390 || path === '/'
      await checkGlass(card, handle)
      if (handle) await checkWorkContrast(page, card)
      console.log(path, width, 'production CSS OK')
    }
  }
} finally {
  await browser.close()
}
