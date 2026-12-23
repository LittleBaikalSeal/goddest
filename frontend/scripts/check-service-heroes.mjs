import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { chromium } from 'playwright'

const base = new URL(process.env.TEST_URL || 'http://127.0.0.1:5173/')
const output = process.env.SERVICE_SCREEN_DIR
if (output) await mkdir(output, { recursive: true })
const slugs = ['acne', 'injections', 'aesthetics', 'hardware', 'skin-lesion-removal',
  'trichology', 'body-contouring', 'hair-removal', 'spa']
const { services } = await (await fetch(new URL('/api/v1/catalogue', base))).json()
const { items } = await (await fetch(new URL('/api/v1/reviews', base))).json()
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })

async function inspect(page, width, slug) {
  const service = services.find(item => item.slug === slug)
  const reviews = items.filter(item => item.serviceIds.includes(service.id))
  const desktop = width >= 960
  const label = slug + ' ' + width
  await page.goto(new URL('/services/' + slug, base).href, { waitUntil: 'domcontentloaded' })
  const hero = page.locator(desktop ? '.procedure-hero' : '.procedure-mobile')
  const rating = hero.locator('.service-reviews')
  await hero.locator('.procedure-photo > img').evaluate(img => img.decode())
  await page.evaluate(() => document.fonts.ready)
  if (reviews.length) await rating.waitFor()
  await page.waitForFunction(() => document.querySelector('.procedure-photo canvas')?.dataset.ready === 'true')
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
  const layout = await page.evaluate(() => {
    const rect = selector => {
      const node = document.querySelector(selector)
      if (!node) return null
      const { x, y, width, height } = node.getBoundingClientRect()
      return [x, y, width, height].map(Math.round)
    }
    const filters = [...document.querySelectorAll('.consultation-fade .progressive-blur-layer')]
    return {
      title: rect('.procedure-hero h1, .consultation-text h2'),
      photo: rect('.detail-hero-media, .service-hero-photo'),
      play: rect('.procedure-photo button'),
      rating: rect('.service-reviews'),
      fields: rect('.procedure-characteristics'),
      info: rect('#service-info'),
      filters: filters.map(layer => getComputedStyle(layer).backdropFilter),
      overflow: document.documentElement.scrollWidth > innerWidth,
      webgl: document.querySelector('.procedure-photo canvas')?.dataset.ready === 'true',
    }
  })
  assert.equal(layout.overflow, false, label)
  assert.equal(await hero.locator('.detail-hero-copy h1, .consultation-text h2').first().textContent().then(s => s.trim()), service.title, label)
  assert.equal(await hero.locator('.procedure-characteristics dt').count(), service.characteristics.length, label)
  assert.ok(await hero.locator('.procedure-photo button').isDisabled(), label)
  const book = hero.getByRole('link', { name: 'Записаться', exact: true })
  assert.equal(await book.evaluate(a => a.href), new URL('https://клиника.богиня73.рф/book').href)
  assert.ok(await book.isVisible(), label)
  assert.equal(await hero.locator('.detail-hero-actions p, .consultation-price').count(), Number(service.amount !== null))
  if (width === 1920) {
    assert.deepEqual(layout.photo, [40, 232, 992, 751], label)
    assert.deepEqual(layout.play, [496, 568, 80, 80], label)
  }
  if (output) {
    const height = Math.ceil(layout.info[1] + layout.info[3] + 24)
    await page.screenshot({ fullPage: true, path: output + '/' + slug + '-' + width + '.png', clip: { x: 0, y: 0, width, height } })
    await writeFile(output + '/' + slug + '-' + width + '.json', JSON.stringify(layout))
  }
  if (reviews.length) {
    const avg = Math.round(Number((reviews.reduce((sum, item) => sum + item.rating, 0) / reviews.length).toFixed(12)) * 10) / 10
    assert.equal(await rating.locator('.linked-rating > span:first-child').textContent(), avg.toFixed(1).replace('.', ','))
    assert.equal(await rating.locator('.review-star').count(), 5)
    assert.equal(await rating.locator('.rating-demo').count(), Number(reviews.some(item => item.isDemo)))
    await rating.click()
    const cards = page.locator('dialog[open] .review-card')
    await cards.first().waitFor()
    assert.equal(await cards.count(), reviews.length, label)
    assert.equal(await cards.getByText('Тестовый отзыв', { exact: true }).count(), reviews.filter(item => item.isDemo).length)
    assert.deepEqual((await cards.locator('.review-author-line > span').allTextContents()).sort(), reviews.map(item => item.author).sort())
    await page.keyboard.press('ArrowRight')
    assert.equal(new URL(page.url()).pathname, '/services/' + slug)
    assert.ok(await cards.first().isVisible())
    await page.keyboard.press('Escape')
  } else assert.equal(await rating.count(), 0)
  const details = page.locator('#service-info > details')
  const initiallyOpen = await details.evaluate(item => item.open)
  assert.equal(initiallyOpen, desktop && ['acne', 'hardware'].includes(slug), label)
  if (initiallyOpen) await details.locator(':scope > summary').click()
  await hero.getByRole('link', { name: 'Подробнее', exact: true }).click()
  assert.equal(await details.evaluate(item => item.open), true, label)
  await page.waitForURL('**#service-info')
  if (slug === 'acne' && width === 320) {
    const brokenWords = await details.locator('details > summary strong').evaluateAll(headings =>
      headings.flatMap(heading => {
        const range = document.createRange()
        const broken = []
        for (const word of heading.textContent.matchAll(/\p{Letter}+/gu)) {
          range.setStart(heading.firstChild, word.index)
          range.setEnd(heading.firstChild, word.index + word[0].length)
          if (range.getClientRects().length > 1) broken.push(word[0])
        }
        return broken
      }))
    assert.deepEqual(brokenWords, [], 'Words in section headings should fit the narrow layout')
  }
  await details.locator(':scope > summary').click()
  assert.equal(await details.evaluate(item => item.open), false)
  assert.ok(await page.evaluate(() => !!(document.querySelector('#promotions')?.compareDocumentPosition(document.querySelector('.related-articles')) & Node.DOCUMENT_POSITION_FOLLOWING)))
  if (reviews.length && (width === 390 || width === 1920)) {
    await page.locator(desktop ? '#reviews .reviews-all' : '#reviews .reviews-mobile button[aria-label^="Прочитать"]').first().click()
    await page.locator('dialog[open] .review-card').first().waitFor()
    assert.equal(await page.locator('dialog[open] .review-card').count(), reviews.length)
    await page.keyboard.press('Escape')
  }
  console.log(label, 'ok', JSON.stringify(layout.rating))
}

async function matrix(widths) {
  const page = await browser.newPage({ reducedMotion: 'reduce' })
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  page.setDefaultTimeout(15000)
  await page.route(/^https:/, route => route.abort())
  for (const width of widths) {
    await page.setViewportSize({ width, height: width < 960 ? 1600 : 1350 })
    for (const slug of slugs) await inspect(page, width, slug)
  }
  assert.deepEqual(errors, [])
  await page.close()
}

async function checkRatingStates() {
  const page = await browser.newPage({ viewport: { width: 320, height: 844 } })
  const service = services.find(item => item.slug === 'acne')
  let rows = []
  await page.route('**/api/v1/reviews', route => route.fulfill({ json: { items: rows } }))
  await page.goto(new URL('/services/acne', base).href)
  await page.locator('.procedure-photo').waitFor()
  const rating = page.locator('.service-reviews')
  assert.equal(await rating.count(), 0)
  assert.equal(await page.locator('#reviews').count(), 0)
  for (const [count, text] of [[1, '1 отзыв'], [2, '2 отзыва'], [11, '11 отзывов'], [12, '12 отзывов'], [21, '21 отзыв']]) {
    rows = Array.from({ length: count }, (_, index) => ({
      id: 'fixture-' + index, author: 'Тест ' + index, date: '2026-01-02', isDemo: true,
      source: 'manual', branch: '', branchId: null, text: 'Тест', photos: [], serviceIds: [service.id],
      specialistIds: [], rating: count === 12 ? (index < 7 ? 4.2 : 4.8) : (index ? 4.8 : 4.1),
    }))
    await page.reload()
    assert.equal(await rating.locator('.specialist-review-count').textContent(), text)
    if (count === 2 || count === 12) assert.equal(await rating.locator('.linked-rating > span:first-child').textContent(), '4,5')
  }
  await page.close()
  console.log('Empty, fractional rating and Russian plurals ok')
}

try {
  await checkRatingStates()
  await matrix([1920, 1280, 320, 390, 768])
} finally {
  await browser.close()
}
