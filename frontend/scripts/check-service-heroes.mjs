import { checkBlurContrast } from './check-blur.mjs'
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { chromium } from 'playwright'

const base = new URL(process.env.TEST_URL || 'http://127.0.0.1:5173/')
const output = process.env.SERVICE_SCREEN_DIR
if (output) await mkdir(output, { recursive: true })
const slugs = ['acne', 'injections', 'aesthetics', 'hardware', 'skin-lesion-removal',
  'trichology', 'body-contouring', 'hair-removal', 'post-plastic-surgery', 'spa',
  'skin-diagnostics', 'consultations', 'botulinum-therapy', '42ebfe3e-54d8-4c43-87e3-fbe32e53e909',
  'massage-ulyanovsk', 'face-massage', 'hardware-body-contouring', 'pdrn']
const catalogue = await (await fetch(new URL('/api/v1/catalogue', base))).json()
const { services } = catalogue
const { items } = await (await fetch(new URL('/api/v1/reviews', base))).json()
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })

// Accepted S01–S09 mobile composition (docs/acceptance-services/registry.md).
// Reference CSS radii from the pre-refactor render, 16px combined backdrop blur.
// Figma RWpu2v5zr1bjmTnCrLJ7H1 at 1920px, including revised 5141:91439 and 5141:101269.
// Injections (5141:86462) and PDRN (5165:39667) share the procedure template.
const frames = [[747,437,1141,637],[919,185,762,1072],[742,293,1116,817],[810,277,1106,817],
  [810,277,1106,817],[810,277,1106,817],[810,337,1106,757],[771,337,1106,757],[771,337,1106,757],[797,390,1080,682],
  [740,316,1194,796],[797,392,1080,720],[770,356,1134,716],[886,307,901,901],
  [797,352,1080,720],[797,352,1080,720],[797,352,1080,720],[797,390,1080,682]]
const mobileRadii = [2, 3.4641, 4.47214, 5.2915, 6, 6.63325, 7.2111, 7.74597]

async function checkFade(page, layout, desktop, label) {
  const scale = desktop ? page.viewportSize().width / 1920 * 40 / 16 : 1
  assert.equal(layout.filters.length, mobileRadii.length, label)
  for (const [i, expected] of mobileRadii.entries()) {
    const radius = /^blur\(([\d.]+)px\)$/.exec(layout.filters[i])
    assert.ok(radius && Math.abs(Number(radius[1]) - expected * scale) < .001, label + ' blur layer ' + i)
  }
  if (desktop) return
  const fade = page.locator('.procedure-mobile .consultation-fade')
  assert.equal((await fade.boundingBox())?.height, 190, label)
  const masks = await fade.locator('.progressive-blur-layer').evaluateAll(nodes => nodes.map(node => {
    const style = getComputedStyle(node)
    return [style.maskImage, node.getBoundingClientRect().height, style.opacity, style.visibility]
  }))
  for (const [index, [mask, height, opacity, visibility]] of masks.entries()) {
    const stops = Array.from(mask.matchAll(/([\d.]+)%/g), match => Number(match[1]))
    assert.match(mask, /^linear-gradient/, label)
    assert.deepEqual(stops, [Math.max(0, index * 12.5 - 6.25), Math.min(100, index * 12.5 + 18.75)], label)
    assert.deepEqual([height, opacity, visibility], [190, '1', 'visible'], label)
  }
}

async function inspect(page, width, slug) {
  const service = services.find(item => item.slug === slug)
  const reviews = items.filter(item => item.serviceIds.includes(service.id))
  const desktop = width >= 960
  const label = slug + ' ' + width
  await page.goto(new URL('/services/' + slug, base).href, { waitUntil: 'domcontentloaded' })
  const hero = page.locator(desktop ? '.treatment' : '.procedure-mobile')
  const rating = hero.locator('.service-reviews')
  await hero.locator('.treatment-frame img, .procedure-photo > img').evaluate(img => img.decode())
  await page.evaluate(() => document.fonts.ready)
  if (reviews.length) await rating.waitFor()
  assert.equal(await hero.locator('.procedure-photo canvas').count(), 0)
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
  const layout = await page.evaluate(() => {
    const rect = selector => {
      const node = document.querySelector(selector)
      if (!node) return null
      const { x, y, width, height } = node.getBoundingClientRect()
      return [x, y, width, height].map(Math.round)
    }
    const filters = [...document.querySelectorAll('.consultation-fade .progressive-blur-layer, .treatment-fade:last-child .progressive-blur-layer')]
    return {
      title: rect('.treatment-copy h2, .consultation-text h2'),
      photo: rect('.treatment-frame, .service-hero-photo'),
      play: rect('.procedure-photo button'),
      rating: rect('.service-reviews'),
      fields: rect('.procedure-characteristics'),
      info: rect('#service-info'),
      filters: filters.map(layer => getComputedStyle(layer).backdropFilter),
      overflow: document.documentElement.scrollWidth > innerWidth,
      webgl: document.querySelector('.procedure-photo canvas')?.dataset.ready === 'true',
    }
  })
  await checkFade(page, layout, desktop, label)
  if (width === 390 && slug === 'acne') {
    await checkBlurContrast(page, page.locator('.consultation-fade'), '.consultation-fade', '.consultation-fade .progressive-blur-layer, .treatment-fade:last-child .progressive-blur-layer')
  }
  assert.equal(layout.overflow, false, label)
  const expectedTitle = ['trichology', 'skin-diagnostics', 'spa', 'pdrn'].includes(slug) ? service.cardTitle : service.title
  assert.equal(await hero.locator('.treatment-copy h2, .consultation-text h2').first().textContent().then(s => s.trim()), expectedTitle, label)
  assert.equal(await hero.locator('.procedure-characteristics dt').count(), service.characteristics.length, label)
  assert.equal(await hero.locator('.procedure-photo button').count(), 0, label)
  const book = hero.getByRole('link', { name: 'Записаться', exact: true })
  assert.equal(await book.evaluate(a => a.href), new URL('https://клиника.богиня73.рф/book').href)
  assert.ok(await book.isVisible(), label)
  assert.equal(await hero.locator('.treatment-price, .consultation-price').count(), Number(service.amount !== null))
  if (width === 1920) {
    assert.deepEqual(layout.photo, frames[slugs.indexOf(slug)], label)
    assert.deepEqual(layout.play, null, label)
  }
  if (output) {
    const height = layout.info ? Math.ceil(layout.info[1] + layout.info[3] + 24) : 1112
    await page.screenshot({ fullPage: true, path: output + '/' + slug + '-' + width + '.png', clip: { x: 0, y: 0, width, height } })
    await writeFile(output + '/' + slug + '-' + width + '.json', JSON.stringify(layout))
  }
  if (reviews.length) {
    const rated = reviews.filter(item => item.rating !== null)
    const avg = Math.round(Number((rated.reduce((sum, item) => sum + item.rating, 0) / rated.length).toFixed(12)) * 10) / 10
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
  assert.equal(await page.locator('#reviews').count(),Number(!!reviews.length))
  if (desktop) assert.deepEqual((await page.locator('#reviews [data-review]').evaluateAll(nodes =>
    nodes.map(node => node.dataset.review))).sort(),reviews.map(r=>r.id).sort())
  assert.equal(await page.locator('.spa-certificate').count(),Number(slug === 'spa'))
  if (slug === 'post-plastic-surgery') {
    assert.equal(await page.locator('#prices').count(), 0)
    assert.ok(service.description && (await page.locator('#service-info').textContent()).includes(service.description))
  }
  const details = page.locator('#service-info > details')
  const initiallyOpen = await details.evaluate(item => item.open)
  assert.equal(initiallyOpen, desktop && ['acne', 'hardware', 'injections'].includes(slug), label)
  if (initiallyOpen) await details.locator(':scope > summary').click()
  if (desktop) await details.locator(':scope > summary').click()
  else await hero.getByRole('link', { name: 'Подробнее', exact: true }).click()
  assert.equal(await details.evaluate(item => item.open), true, label)
  if (!desktop) await page.waitForURL('**#service-info')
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
  if (service.articleIds.length) {
    const previous = slug === 'skin-lesion-removal' ? '#promotions' : '.booking-panel'
    assert.ok(await page.evaluate(selector => !!(document.querySelector(selector)?.compareDocumentPosition(document.querySelector('.related-articles')) & Node.DOCUMENT_POSITION_FOLLOWING), previous))
  }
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
  const slug = 'post-plastic-surgery'
  const empty = services.map(item => item.slug === slug
    ? { ...item, description: '', summary: '', details: [], equipmentIds: [], heroImage: null, characteristics: [] }
    : item)
  await page.route('**/api/v1/catalogue', route => route.fulfill({ json: { ...catalogue, services: empty } }))
  await page.route('**/api/v1/works**', route => route.fulfill({ json: { items: [] } }))
  for (const width of [390, 1920]) {
    await page.setViewportSize({ width, height: 1080 })
    await page.goto(new URL('/services/' + slug, base).href)
    await page.locator('.booking-panel').waitFor()
    assert.equal(await page.locator('#service-info, #prices, #works, .procedure-characteristics, .procedure-photo, .treatment-art, a[href="#service-info"]').count(), 0)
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

async function checkNewService() {
  const page = await browser.newPage({ reducedMotion: 'reduce' })
  page.setDefaultTimeout(10000)
  const id = crypto.randomUUID()
  const slug = 'test-' + crypto.randomUUID()
  const photo = services.find(item => item.heroImage).heroImage
  const service = {
    ...services[0], id, slug, title: 'Новая услуга', cardTitle: 'Карточка', medicalCode: 'TEST.01',
    defaultHero: false, pairedPortraits: false, heroImage: photo, amount: 125000, oldAmount: null, priceFrom: false,
    summary: 'Краткое описание', description: 'Описание услуги', details: [{ title: 'Этапы', paragraphs: ['Первый этап'] }],
    characteristics: [{ name: 'Время', value: '30 минут' }],
  }
  const review = {
    id: 'test-review', author: 'Тест', date: '2026-01-02', source: 'manual', branch: '', branchId: null,
    text: 'Тестовый отзыв', photos: [], serviceIds: [id], specialistIds: [], rating: 4.5,
  }
  const work = { id: 'work', serviceIds: [service.id], categoryId: null, category: null, title: 'Результат', before: photo, after: photo }
  await page.route('**/api/v1/works?serviceId=' + id, route => route.fulfill({ json: { items: [work] } }))
  for (const width of [390, 1920]) {
    await page.setViewportSize({ width, height: 1080 })
    const hero = page.locator(width === 390 ? '.procedure-mobile' : '.procedure-hero')
    for (const [label, changes] of Object.entries({
      full: {}, noPhoto: { heroImage: null }, noPrice: { amount: null, oldAmount: null },
      noFields: { characteristics: [] }, noReviews: {}, summaryOnly: { description: '', details: [] },
    })) {
      const item = { ...service, ...changes }
      const category = { id: crypto.randomUUID(), position: 0, parentId: null, title: 'Отдельный прайс' }
      const pricesPath = '**/api/v1/services/' + slug + '/prices'
      const tariff = {
        id: crypto.randomUUID(), title: 'Тариф для проверки', description: '', medicalCode: 'TEST.01',
        durationMin: 30, isNew: true, image: null, position: 0,
        placements: [{ categoryId: category.id, position: 0 }],
        priceKind: item.amount === null ? 'unspecified' : 'fixed',
        options: item.amount === null ? [] : [{ amount: item.amount, amountMax: null, oldAmount: 150000, label: '' }],
      }
      await page.route(pricesPath, route => route.fulfill({ json: { categories: [category], items: [tariff] } }))
      const reviews = label === 'noReviews' ? [{ ...review, serviceIds: [services[0].id] }] : [review]
      await page.route('**/api/v1/catalogue', route => route.fulfill({ json: { ...catalogue, services: [item, ...services] } }))
      await page.route('**/api/v1/reviews', route => route.fulfill({ json: { items: reviews } }))
      const loaded = page.waitForResponse('**/api/v1/reviews')
      await page.goto(new URL('/services/' + slug, base).href)
      await loaded
      await page.locator('#works .before-after').first().waitFor()
      assert.equal(await hero.locator('.detail-hero-copy h1, .consultation-text > h2').textContent(), item.title)
      assert.equal(await hero.locator('.procedure-photo').count(), Number(!!item.heroImage))
      if (item.heroImage) {
        const image = hero.locator('.procedure-photo > img')
        await image.evaluate(img => img.decode())
        assert.equal(await image.getAttribute('src'), item.heroImage)
      } else {
        assert.equal(await hero.locator('.detail-hero-media:visible, .consultation-art:visible').count(), 0)
      }
      const price = hero.locator('.detail-hero-actions p, .consultation-price')
      assert.equal(await price.count(), Number(item.amount !== null))
      if (item.amount !== null) assert.equal(await price.textContent(), '1 250 ₽')
      assert.deepEqual(await hero.locator('dd').allTextContents(), item.characteristics.map(field => field.value))
      assert.ok(await hero.getByRole('link', { name: 'Записаться' }).isVisible())
      await hero.getByRole('link', { name: 'Подробнее' }).click()
      await page.locator('#service-info.procedure-info > details[open]').waitFor()
      const info = await page.locator('#service-info > details > .info-row-details').textContent()
      assert.ok(info.includes(item.description || item.summary))
      if (item.details.length) assert.ok(info.includes('Первый этап'))
      const row = page.locator('.service-prices li').filter({ hasText: tariff.title })
      await row.waitFor()
      assert.equal(await row.locator('a,button').count(), 1)
      assert.equal(await row.locator('a').evaluate(a => a.href), new URL('https://клиника.богиня73.рф/book').href)
      assert.equal(await row.locator('.price-table-value').count(), Number(item.amount !== null))
      if (item.amount !== null) assert.match(await row.locator('.price-table-value').textContent(), /1 250 ₽.*1 500 ₽/)
      if (label !== 'noReviews') await hero.locator('.service-reviews').waitFor()
      assert.equal(await hero.locator('.service-reviews').count(), Number(label !== 'noReviews'))
      assert.equal(await page.locator('#reviews').count(), Number(label !== 'noReviews'))
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false)
      await page.unroute('**/api/v1/catalogue')
      await page.unroute(pricesPath)
      await page.unroute('**/api/v1/reviews')
      console.log('New service', width, label, 'ok')
    }
  }
  await page.close()
}

try {
  await checkNewService()
  await checkRatingStates()
  await matrix([1920, 1440, 1280, 1024, 320, 390, 768])
} finally {
  await browser.close()
}
