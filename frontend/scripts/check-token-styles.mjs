import { chromium } from 'playwright'
import { mkdir, mkdtemp, readFile, rename, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = dirname(dirname(fileURLToPath(import.meta.url)))
const base = join(root, '.visual-regression.local')
const dist = join(root, process.env.TOKEN_DIST || 'dist')
const record = process.argv.includes('--record')
const baseline = join(base, 'before')
await mkdir(base, { recursive: true })
const folder = record ? await mkdtemp(join(base, 'record-')) : join(base, 'after')
if (!record) await mkdir(folder, { recursive: true })
const routes = ['/', '/services', '/services/acne', '/works', '/specialists', '/prices',
  '/promotions', '/about', '/reviews', '/contacts', '/articles', '/jobs', '/loyalty', '/legal']
const loyalty = JSON.parse(await readFile(join(root, '../backend/scripts/loyalty.json'), 'utf8'))
const fixtures = {
  '/api/v1/loyalty': {
    program: { ...loyalty.program, image: '/friends.webp' },
    offers: loyalty.offers.map(row => ({ ...row, id: row.slug })),
  },
  '/api/v1/branches': { items: [] },
  '/api/v1/catalogue': {
    'service-categories': [{ id: 'consultations', title: 'Консультации' }],
    services: [{ id:'acne', slug:'acne', title:'Лечение акне', heroImage:'/before.png',
      amount:600000,oldAmount:null,specialistIds:[], details:[] }],
  },
  '/api/v1/specialists': { items: [] },
  '/api/v1/works': Array.from({ length: 5 }, (_, i) => ({
    id: String(i), categoryId: 'consultations', category: 'Консультации', title: 'Работа ' + i,
    before: '/before.png', after: '/after.png',
  })),
  '/api/v1/reviews': Array.from({ length: 5 }, (_, i) => ({
    id: String(i), branchId: null, photos: [], serviceIds: [], specialistIds: [], author: 'Анна', source: 'manual', rating: 5, text: 'Спасибо!',
    branch: 'Ульяновск', date: '2026-01-01',
  })),
}

async function serve(route) {
  const { origin, pathname } = new URL(route.request().url())
  if (origin !== 'https://preview.test') return route.abort()
  if (Object.hasOwn(fixtures, pathname)) return route.fulfill({ json: fixtures[pathname] })
  if (pathname === '/friends.webp') return route.fulfill({ path: join(root, 'src/features', loyalty.program.image) })
  if (['/before.png', '/after.png'].includes(pathname)) {
    return route.fulfill({ path: join(root, 'src/features/works/assets', pathname) })
  }
  return route.fulfill({ path: join(dist, route.request().isNavigationRequest() ? 'index.html' : pathname) })
}

function snapshot() {
  const properties = ('color background-color font-family font-weight font-size line-height letter-spacing opacity ' +
    'padding margin row-gap column-gap border-radius border-color outline-color width height box-shadow filter backdrop-filter').split(' ')
  const rows = []
  for (const el of document.querySelectorAll('body, body *')) {
    for (const pseudo of ['', '::before', '::after']) {
      const style = getComputedStyle(el, pseudo || null)
      if (pseudo && style.content === 'none') continue
      rows.push([el.localName + pseudo, ...properties.map(key => style.getPropertyValue(key))])
    }
  }
  return { properties, rows }
}

// Exercise state changes only after capturing the initial layout.
async function checkInteractions(page, path, width) {
  if (path === '/' && width === 390) {
    const toggle = page.locator('.hero-menu-toggle')
    await toggle.click()
    await page.locator('dialog.header-mobile[open]').waitFor()
    await page.getByRole('button', { name: 'Закрыть меню' }).click()
    await page.locator('dialog.header-mobile[open]').waitFor({ state: 'hidden' })
  }
  if (path === '/reviews') {
    await page.locator('.review-open').first().click()
    await page.locator('.reviews-dialog .review-card--full').waitFor()
    await page.getByRole('button', { name: 'Закрыть', exact: true }).click()
    await page.locator('.reviews-dialog').waitFor({ state: 'hidden' })
  }
  if (path === '/jobs') {
    const search = page.getByRole('searchbox')
    await search.fill('xyz')
    await page.locator('.catalogue-message').waitFor()
    await search.fill('')
    await page.locator('.job-grid a').first().click()
    await page.locator('.job-hero form').waitFor()
    const row = page.locator('.info-row').first()
    await row.locator('summary').click()
    await row.locator('.info-row-details').waitFor()
    await row.locator('summary').click()
    await row.locator('.info-row-details').waitFor({ state: 'hidden' })
  }
}

// Fix raster scheduling for translucent surfaces on long pages.
const browser = await chromium.launch({ args: [
  '--enable-unsafe-swiftshader', '--disable-gpu', '--disable-skia-runtime-opts',
  '--num-raster-threads=1', '--run-all-compositor-stages-before-draw',
] })
let failures = 0
try {
  for (const width of [1920, 390]) {
    for (const path of width === 1920 ? routes : ['/', '/jobs', '/services']) {
      const name = width + '-' + (path.slice(1).replaceAll('/', '-') || 'home')
      const page = await browser.newPage({
        viewport: { width, height: width === 1920 ? 1080 : 844 },
        reducedMotion: 'reduce', locale: 'ru-RU', timezoneId: 'Europe/Moscow',
      })
      page.on('pageerror', error => { console.error(name, error.message); failures++ })
      await page.route('**/*', serve)
      await page.goto('https://preview.test' + path, { waitUntil: 'networkidle' })
      await page.waitForSelector('.hero-header')
      await page.addStyleTag({ content: '*,*::before,*::after{animation:none!important;transition:none!important}' })
      await page.evaluate(async () => {
        await Promise.all(Array.from(document.images, img => { img.loading = 'eager'; return img.decode() }))
        await document.fonts.ready
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
      })
      const styles = await page.evaluate(snapshot)
      const image = await page.screenshot({ fullPage: true, animations: 'disabled', timeout: 120_000 })
      await checkInteractions(page, path, width)
      await page.close()
      const files = { '.json': Buffer.from(JSON.stringify(styles)), '.png': image }
      for (const [ext, bytes] of Object.entries(files)) {
        await writeFile(join(folder, name + ext), bytes)
        if (!record && !bytes.equals(await readFile(join(baseline, name + ext)))) {
          console.error('Changed', name + ext)
          failures++
        }
      }
      console.log(name, styles.rows.length, 'style samples')
    }
  }
} finally {
  await browser.close()
}
if (failures) process.exitCode = 1
else if (record) {
  // Publish only a complete run and keep the previous reference available.
  try {
    await rename(baseline, join(base, 'before-' + Date.now()))
  } catch (error) {
    if (error.code !== 'ENOENT') throw error
  }
  await rename(folder, baseline)
}
