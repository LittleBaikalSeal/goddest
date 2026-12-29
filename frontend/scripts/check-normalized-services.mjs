// Read-only acceptance on the local catalogue after normalization.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'

const base = new URL(process.env.TEST_URL ?? 'http://127.0.0.1:5173').origin
assert.match(base, /^http:\/\/127\.0\.0\.1:\d+$/)
async function get(path) {
  const response = await fetch(base + '/api/v1/' + path)
  assert.equal(response.status, 200, path)
  return response.json()
}
const { services, redirects } = await get('catalogue')
const { menu, home, catalogue } = await get('showcases')
const { items: reviews } = await get('reviews')
assert.equal(redirects.length, 13)
assert.equal(new Set(redirects.map(link => link.priceItemId)).size, redirects.length)
assert.deepEqual(services.filter(s => s.menuPosition != null).map(s => s.id), menu.map(s => s.id))
const counts = [menu.length, menu.flatMap(s => s.menuCategories).length, home.length, catalogue.length]
console.log('Menu, children, home, slides', counts)
for (const service of services) {
  const { items, categories } = await get('services/' + service.slug + '/prices')
  for (const link of service.menuCategories) assert(categories.some(c => c.id === link.id), link.title)
  for (const link of redirects.filter(r => r.targetSlug === service.slug))
    assert(items.some(item => item.id === link.priceItemId), link.slug)
  service.hasPrices = items.length > 0
}

const browser = await chromium.launch()
const errors = []
async function tab(width) {
  const page = await browser.newPage({ baseURL: base, viewport: { width, height: 900 }, reducedMotion: 'reduce' })
  page.on('pageerror', e => errors.push(e.message))
  page.setDefaultTimeout(10000)
  await page.route('**/*', route => {
    const req = route.request()
    if (new URL(req.url()).origin !== base || req.method() !== 'GET') return route.abort()
    return route.continue()
  })
  return page
}

async function showcases(width) {
  const page = await tab(width)
  await page.goto('/')
  const section = page.locator('#services')
  await section.waitFor()
  for (const [index, service] of home.entries()) {
    if (index) await section.getByLabel('Следующая услуга').click()
    const active = width < 960 ? '.mobile-carousel > div:not([inert]) a' : '.service-card[data-active=true]'
    const card = section.locator(active + '[href="/services/' + service.slug + '"]')
    await card.waitFor()
    await card.scrollIntoViewIfNeeded()
    await card.locator('img').evaluate(img => img.decode())
  }
  await page.evaluate(() => window.scrollTo(0,0))
  await page.locator('header[data-scroll=top]').waitFor()
  const desktop = width >= 1200
  if (desktop) await page.locator('.header-services > a').hover()
  else {
    await page.locator('.hero-menu-toggle').click()
    await page.locator('button[aria-controls="mobile-services"]').click()
  }
  const host = page.locator(desktop ? '#desktop-services' : '#mobile-services')
  const links = host.locator('[data-service-link]')
  await links.first().waitFor()
  assert.deepEqual(await links.evaluateAll(nodes => nodes.map(n => n.getAttribute('href'))),
    menu.map(service => '/services/' + service.slug))
  for (const [index, service] of menu.entries()) {
    if (!service.menuCategories.length) continue
    if (desktop) await links.nth(index).focus()
    else await host.locator('[aria-controls="categories-' + service.id + '"]').click()
    const children = host.locator('[id="categories-' + service.id + '"] a')
    await children.first().waitFor()
    assert.deepEqual(await children.evaluateAll(nodes => nodes.map(n => n.getAttribute('href'))),
      service.menuCategories.map(c => '/services/' + service.slug + '?priceCategory=' + c.id + '#prices'))
  }
  console.log(width, 'home cards, all menu links and children')
  await page.close()
}

async function routes(width) {
  const page = await tab(width)
  const checkService = async service => {
    await page.waitForURL(base + '/services/' + service.slug)
    const hero = page.locator('.treatment-copy h2, .procedure-hero h1, .procedure-mobile .consultation-text h2').first()
    await hero.waitFor().catch(async error => {
      console.error(service.slug, page.url(), errors, (await page.locator('body').innerText()).slice(0,200))
      throw error
    })
    assert.equal(await hero.textContent(), service.slug === 'acne' ? service.title : service.cardTitle || service.title)
    if (service.hasPrices) await page.locator('#prices [data-price-id]').first().waitFor()
    else assert.equal(await page.locator('#prices').count(), 0)
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), service.slug)
  }
  for (const [i, service] of services.entries()) {
    if (!i || width >= 960) await page.goto('/services/' + service.slug, { waitUntil: 'domcontentloaded' })
    else await page.locator('.procedure-mobile').getByLabel('Следующая услуга').click()
    await checkService(service)
  }
  if (width < 960) {
    await page.locator('.procedure-mobile').getByLabel('Следующая услуга').click()
    await checkService(services[0])
    await page.locator('.procedure-mobile').getByLabel('Предыдущая услуга').click()
    await checkService(services.at(-1))
  }
  console.log(width, services.length, 'service routes, prices, navigation')
  await page.close()
}

async function aliases(width) {
  const page = await tab(width)
  for (const { slug, targetSlug, priceItemId } of redirects) {
    assert(!services.some(s => s.slug === slug), slug)
    await page.goto('/services/' + slug + '?utm_source=test', { waitUntil: 'domcontentloaded' })
    await page.waitForURL(base + '/services/' + targetSlug + '?utm_source=test&priceItem=' + priceItemId + '#prices')
    const row = page.locator('#prices [data-price-id="' + priceItemId + '"] [data-price-target]')
    await row.waitFor()
    await page.waitForFunction(() => {
      const row = document.querySelector('[data-price-target]')
      const rect = row?.getBoundingClientRect()
      return row === document.activeElement && rect.top >= 60 && rect.top < innerHeight
    })
  }
  console.log(width, redirects.length, 'legacy links, exact row, focus, scroll')
  await page.close()
}

async function filters(width) {
  const page = await tab(width)
  await page.goto('/reviews')
  const contour = services.find(s => s.title === 'Контурная пластика')
  const expected = reviews.filter(r => r.serviceIds.includes(contour.id))
  const grid = page.locator('.review-catalogue')
  await grid.locator('.review-tile').first().waitFor()
  const select = grid.locator('.catalogue-select').filter({ hasText: 'Услуга' }).locator('select')
  await select.waitFor({ state: 'attached' })
  assert.deepEqual(await select.locator('option').evaluateAll(nodes => nodes.map(n => n.value)),
    ['', ...services.filter(s => reviews.some(r => r.serviceIds.includes(s.id))).map(s => s.id)])
  if (width < 960) await grid.getByRole('button', { name: contour.title, exact: true }).click()
  else await select.selectOption(contour.id)
  assert.equal(await select.inputValue(), contour.id)
  const next = grid.getByLabel('Следующая страница')
  const texts = []
  for (;;) {
    texts.push(...await grid.locator('.review-tile').evaluateAll(tiles =>
      tiles.map(t => t.querySelector('.review-text')?.textContent ?? '')))
    if (!await next.count() || await next.isDisabled()) break
    await next.click()
  }
  assert.deepEqual(texts.sort(), expected.map(r => r.text.trim() ? r.text : '').sort())
  console.log(width, expected.length, 'reviews for contour, no empty service filters')

  // Works in the live collection may all be drafts. Exercise multi-page and unlinked works in Chromium only.
  const [a, b] = services
  const image = '/api/v1/media/work-preview.svg'
  await page.route('**' + image, route => route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200"/>' }))
  await page.route('**/api/v1/works', route => route.fulfill({ json: { items: [[a.id, b.id], [a.id], []].map((serviceIds, index) => ({
    id: 'preview-' + index, serviceIds, categoryId: null, category: null, title: 'Работа ' + index,
    before: image, after: image,
  })) } }))
  await page.goto('/works')
  const works = page.locator('.works-catalogue')
  const buttons = works.getByRole('group', {name:'Категории работ'}).getByRole('button')
  await buttons.first().waitFor()
  assert.deepEqual(await buttons.allTextContents(), ['Все',a.title,b.title])
  await buttons.nth(2).click()
  await works.getByRole('slider', {name:/Работа 0/}).waitFor()
  assert.equal(await works.getByRole('slider').count(), 1)
  await buttons.first().click()
  await works.getByLabel('Найти работу').fill('Работа 2')
  await works.getByRole('slider', {name:/Работа 2/}).waitFor()
  assert.equal(await buttons.count(), 0)
  console.log(width,'multi-service and unlinked works')
  await page.close()
}

try {
  const checks = { showcases, filters, aliases, routes }
  for (const name of Object.keys(checks)) {
    if (process.argv[2] && process.argv[2] !== name) continue
    for (const width of [390, 768, 1440]) await checks[name](width)
  }
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
