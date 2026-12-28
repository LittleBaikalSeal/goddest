// Public local catalogue. No writes or external booking requests.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'

const base = new URL(process.env.TEST_URL || 'http://127.0.0.1:5173').origin
assert.match(base, /^http:\/\/127\.0\.0\.1:\d+$/)
const api = async path => (await fetch(base + '/api/v1/' + path)).json()
const { menu, catalogue } = await api('showcases')
const spa = menu.find(s => s.slug === 'spa')
const aesthetics = menu.find(s => s.slug === 'aesthetics')
const path = (s, i) => '/services/' + s.slug + '?priceCategory=' + s.menuCategories[i].id + '#prices'
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
const errors = []
async function tab(width, height = 844) {
  const page = await browser.newPage({ viewport: { width, height }, reducedMotion: 'reduce', hasTouch: width < 1200 })
  page.on('pageerror', e => errors.push(e.message))
  page.setDefaultTimeout(7500)
  await page.route('**/*', route => route.request().url().startsWith(base + '/') && route.request().method() === 'GET'
    ? route.continue() : route.abort())
  return page
}

async function top(page) {
  await page.evaluate(() => window.scrollTo(0, 0))
  await page.locator('header[data-scroll="top"]').waitFor()
}

async function open(page) {
  if (page.viewportSize().width >= 1200) {
    await page.locator('.header-services > a').hover()
    await page.locator('.header-services-panel').waitFor()
  } else {
    await page.locator('.hero-menu-toggle').click()
    await page.locator('button[aria-controls="mobile-services"]').click()
    assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).overflow), 'hidden')
  }
}

async function choose(page, service, index) {
  await top(page)
  await open(page)
  const link = page.locator('a[data-service-link][href="/services/' + service.slug + '"]:visible')
  if (index === undefined) return link.click()
  if (page.viewportSize().width >= 1200) await link.hover()
  else await link.locator('xpath=following-sibling::button').click()
  const item = page.locator('.header-categories a[href="' + path(service, index) + '"]:visible')
  await item.click()
  await page.waitForURL(base + path(service, index))
  const destination = service.menuCategories[index]
  const { categories } = await api('services/' + service.slug + '/prices')
  const parent = categories.find(c => c.id === destination.id)?.parentId
  if (parent) await subsection(page, categories.find(c => c.id === parent).title, destination.title)
  else await selected(page, destination.title)
}

async function selected(page, title) {
  const button = page.locator('#prices').getByRole('button', { name: title, exact: true, pressed: true })
  await button.waitFor()
  await page.waitForFunction(() => {
    const y = document.querySelector('#prices').getBoundingClientRect().top
    return y >= 80 && y < 160
  })
  assert(await button.evaluate(el => {
    const box = el.getBoundingClientRect()
    return box.left >= 0 && box.left < innerWidth
  }))
  assert.equal(await page.locator('.header-services-panel, dialog.header-mobile[open]').count(), 0)
  assert.equal(await page.locator('#prices input[type=search]').inputValue(), '')
}

async function subsection(page, root, title) {
  const section = page.locator('#prices')
  await section.getByRole('button', { name: root, exact: true, pressed: true }).waitFor()
  assert.equal(await section.getByRole('group').count(), 1)
  const { categories, items } = await api(new URL(page.url()).pathname.slice(1) + '/prices')
  const id = new URL(page.url()).searchParams.get('priceCategory')
  assert.equal(categories.find(c => c.id === id).title, title)
  const first = items.find(i => i.placements.some(p => p.categoryId === id))
  await section.locator('.price-row[data-price-target]:focus').waitFor()
  assert.equal(await section.locator('li:has([data-price-target])').getAttribute('data-price-id'), first.id)
  assert.equal(await section.locator('.price-table h3').count(), 0)
  await page.waitForFunction(() => {
    const y = document.querySelector('#prices .price-row[data-price-target]').getBoundingClientRect().top
    return y >= 80 && y < 160
  })
  assert.equal(await page.locator('.header-services-panel, dialog.header-mobile[open]').count(), 0)
  assert.equal(await section.locator('input[type=search]').inputValue(), '')
}

async function navigation(width) {
  const p = await tab(width)
  await p.goto(base + '/services')
  await open(p)
  assert.equal(await p.locator('[data-service-link]:visible').count(), menu.length)
  for (const slug of ['injections', 'pdrn']) {
    assert.equal(await p.locator('a[data-service-link][href="/services/' + slug + '"]:visible').count(), 1)
  }
  assert.equal(menu.flatMap(s => s.menuCategories).filter(c => /pdrn|пдрн/i.test(c.title)).length, 0)
  for (const title of ['Контурная пластика', 'Массаж лица', 'Коррекция фигуры']) {
    assert.equal(menu.filter(s => s.title === title).length, 1, title)
    assert.equal(menu.flatMap(s => s.menuCategories).filter(c => c.title === title).length, 0, title)
    assert.equal(await p.locator('#desktop-services, #mobile-services').getByRole('link', { name: title, exact: true }).count(), 1, title)
  }
  await p.keyboard.press('Escape')
  await p.locator('.header-services-panel, dialog.header-mobile').waitFor({ state: 'hidden' })
  if (width >= 1200) {
    await p.mouse.move(2, 2)
    await open(p)
    await p.mouse.click(10, 500)
    await p.locator('.header-services-panel').waitFor({ state: 'hidden' })
    await p.locator('.header-services > a').press('ArrowDown')
    const firstBranch = menu.findIndex(s => s.menuCategories.length > 0)
    assert(firstBranch >= 0)
    for (let i = 0; i < firstBranch; i++) await p.keyboard.press('ArrowDown')
    await p.locator(`.header-directions a[href="/services/${menu[firstBranch].slug}"]:focus`).waitFor()
    await p.keyboard.press('ArrowRight')
    await p.locator('.header-categories a:focus').waitFor()
    await p.keyboard.press('ArrowLeft')
    await p.locator('.header-directions a:focus').waitFor()
    await p.keyboard.press('Escape')
  }
  let release
  const slow = new Promise(resolve => { release = resolve })
  await p.route('**/api/v1/services/spa/prices', async route => { await slow; await route.continue() })
  const visit = choose(p, spa, 0)
  await p.getByText('Загружаем прайс…').waitFor()
  release()
  await visit
  await p.reload()
  await selected(p, spa.menuCategories[0].title)
  const identity = await p.evaluate(() => performance.timeOrigin)
  await p.locator('#prices').getByLabel('Страница 2', { exact: true }).click()
  await choose(p, spa, 0)
  assert.equal(await p.locator('#prices li[data-price-id]').first().getAttribute('data-price-id'),
    (await api('services/spa/prices')).items[0].id)
  assert.equal(await p.evaluate(() => document.activeElement.id), 'prices')
  await p.getByLabel('Найти услугу в прайсе').fill('Сакура')
  await choose(p, spa, 1)
  await p.goBack()
  await selected(p, spa.menuCategories[0].title)
  await p.goForward()
  await selected(p, spa.menuCategories[1].title)
  assert.equal(await p.evaluate(() => performance.timeOrigin), identity)
  await choose(p, spa)
  await p.waitForURL(base + '/services/spa')
  await p.waitForFunction(() => scrollY === 0)
  const cleaning = aesthetics.menuCategories.findIndex(c => c.title === 'Чистка лица')
  assert(cleaning >= 0)
  await choose(p, aesthetics, cleaning)
  const { items, categories } = await api('services/aesthetics/prices')
  const index = aesthetics.menuCategories.findIndex(c => c.title === 'Эпигенетика')
  const child = aesthetics.menuCategories[index]
  const root = categories.find(c => c.title === 'Пилинги')
  const first = items.findIndex(i => i.placements.some(p => p.categoryId === child.id))
  const expected = Math.floor(first / (width >= 960 ? 8 : 4)) + 1
  assert(expected > 1)
  await choose(p, aesthetics, index)
  assert.equal(Number(await p.locator('#prices .pagination [aria-current]').innerText()), expected)
  await p.reload()
  await subsection(p, root.title, child.title)
  await p.getByLabel('Найти услугу в прайсе').fill('маски')
  await choose(p, aesthetics, index)
  await p.goBack()
  await selected(p, aesthetics.menuCategories[cleaning].title)
  await p.goForward()
  await subsection(p, root.title, child.title)
  await p.goto(base + path(spa, 0).replace('/spa?', '/aesthetics?'))
  await selected(p, 'Все')
  for (const slug of ['injections', 'pdrn']) {
    const service = menu.find(s => s.slug === slug)
    await choose(p, service)
    await p.waitForURL(base + '/services/' + slug)
    await p.locator('#prices .price-row').first().waitFor()
    assert.equal(await p.locator('.treatment-copy > div > h2, .procedure-mobile .consultation-text > h2').textContent(),
      service.cardTitle || service.title)
  }
  await p.close()
  console.log('Navigation, delayed response, history, stale URL, repeat', width)
}

async function swipe(page, hero) {
  const input = page.getByLabel('Найти услугу в прайсе')
  await input.fill('Сакура')
  const rows = () => page.locator('[data-price-id]').evaluateAll(nodes => nodes.map(n => n.dataset.priceId))
  const before = await rows()
  assert.ok(before.length)
  await hero.scrollIntoViewIfNeeded()
  const session = await page.context().newCDPSession(page)
  const bounds = await hero.boundingBox()
  const y = Math.round(bounds.y + 200)
  const touch = (type, x) => session.send('Input.dispatchTouchEvent', { type, touchPoints: x ? [{ x, y }] : [] })
  for (const [from, to, target] of [[290, 90, 1], [90, 290, 0]]) {
    await touch('touchStart', from)
    await touch('touchMove', to)
    await touch('touchEnd')
    await hero.locator('[data-slide-id="' + catalogue[target].id + '"]').waitFor()
    assert.equal(page.url(), base + '/services')
    assert.equal(await input.inputValue(), 'Сакура')
    assert.deepEqual(await rows(), before)
  }
  await session.detach()
}

async function matrix(width) {
  const page = await tab(width, width === 320 ? 370 : 844)
  const data = await api('catalogue')
  for (let i = 0; i < 70; i++) data.services.push({ ...spa, id: 'test-' + i, slug: 'test-' + i,
    title: 'Длинное'.repeat(20), menuPosition: 100 + i, menuCategories: [] })
  await page.route('**/api/v1/catalogue', route => route.fulfill({ json: data }))
  await page.goto(base + '/services')
  const hero = page.locator('.consultation-hero')
  const slide = hero.locator('.consultation-card')
  if (width === 390) await swipe(page, hero)
  await hero.locator('.consultation-book').focus()
  for (const [key, index] of [['ArrowRight', 1], ['ArrowRight', 2], ['ArrowLeft', 1], ['ArrowLeft', 0]]) {
    await page.keyboard.press(key)
    await hero.locator('[data-slide-id="' + catalogue[index].id + '"] .consultation-book:focus').waitFor()
  }
  for (const service of catalogue) {
    assert.equal(await slide.getAttribute('data-slide-id'), service.id)
    assert.equal(await slide.locator('a,button').count(), 1)
    assert.equal(await slide.locator('a').getAttribute('href'), 'https://клиника.богиня73.рф/book')
    await slide.locator('h2').click()
    for (const element of await slide.locator('.consultation-text p, .consultation-price, .consultation-code').all()) {
      await element.click()
    }
    await slide.click({ position: { x: Math.floor(width * .65), y: 180 } })
    assert.equal(page.url(), base + '/services')
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false)
    await hero.getByLabel('Следующий слайд').click()
  }
  await top(page)
  await open(page)
  const last = page.locator('[data-service-link][href$="/test-69"]:visible')
  await last.scrollIntoViewIfNeeded()
  assert(await last.evaluate(el => {
    const box = el.getBoundingClientRect()
    return box.top < innerHeight && box.bottom > 0 && box.left >= 0 && box.right <= innerWidth
      && document.documentElement.scrollWidth <= innerWidth
  }))
  await page.keyboard.press('Escape')
  await page.waitForFunction(() => getComputedStyle(document.documentElement).overflow !== 'hidden')
  await page.close()
  console.log('Slides, neutral card, long menu', width)
}

async function photos() {
  const p = await tab(390)
  const { items } = await api('prices')
  const good = '/price-photo.webp'
  await p.route('**/price-photo.webp*', route => route.fulfill({
    path: new URL('../src/features/prices/assets/consultation-thumb.webp', import.meta.url).pathname,
  }))
  const categories = ['parent', 'child', 'leaf', 'sibling', 'other'].map((id, position) => ({
    id, position, title: id, parentId: ({ child: 'parent', leaf: 'child', sibling: 'parent' })[id] ?? null,
    image: ['child', 'leaf'].includes(id) ? null : good + '?' + id,
  }))
  const rows = ['own', 'category', 'ancestor', 'broken'].map((id, position) => ({
    ...items[0], id, title: 'Item ' + id, position, image: id === 'own' ? good : id === 'broken' ? '/missing.webp' : null,
    placements: (id === 'category' ? ['sibling'] : ['other', 'sibling', 'leaf']).map(categoryId => ({ categoryId, position })),
  }))
  let attempts = 0
  await p.route('**/missing.webp', route => { attempts++; return route.abort() })
  await p.route('**/api/v1/prices', route => route.fulfill({ json: { categories, items: rows } }))
  await p.goto(base + '/prices')
  async function check(id, expected) {
    const photo = p.locator('[data-price-id="' + id + '"] img')
    await photo.scrollIntoViewIfNeeded()
    await p.waitForFunction(([selector, src]) => {
      const img = document.querySelector(selector)
      return img?.complete && img.naturalWidth > 0 && img.getAttribute('src') === src
    }, ['[data-price-id="' + id + '"] img', expected])
    await photo.click()
    assert.equal(p.url(), base + '/prices')
  }
  await check('own', good)
  await check('category', good + '?sibling')
  await check('ancestor', good + '?parent')
  await check('broken', good + '?parent')
  const search = p.getByLabel('Найти услугу в прайсе')
  await search.fill('sibling')
  await check('ancestor', good + '?sibling')
  await search.fill('other')
  await check('ancestor', good + '?other')
  await search.fill('Item')
  await check('broken', good + '?parent')
  await p.getByRole('button', { name: 'other', exact: true }).click()
  await check('ancestor', good + '?other')
  await check('own', good)
  assert.equal(attempts, 1)
  const failed = []
  await p.route('**/failed-*.webp', route => {
    failed.push(new URL(route.request().url()).pathname)
    return route.abort()
  })
  const broken = { ...rows[0], image: '/failed-own.webp' }
  categories.find(c => c.id === 'parent').image = '/failed-parent.webp'
  categories.find(c => c.id === 'sibling').image = '/failed-sibling.webp'
  await p.route('**/api/v1/prices', route => route.fulfill({ json: { categories, items: [broken] } }))
  await p.reload()
  const last = p.locator('[data-price-id]')
  await last.scrollIntoViewIfNeeded()
  await last.locator('.price-table-label:first-child').waitFor()
  assert.equal(await last.locator('img').count(), 0)
  assert.deepEqual(failed, ['/failed-own.webp', '/failed-parent.webp', '/failed-sibling.webp'])
  await search.fill('leaf')
  await last.locator('.price-table-label:first-child').waitFor()
  assert.equal(await last.locator('img').count(), 0)
  await search.fill('Item')
  await check('own', good + '?other')
  assert.equal(failed.length, 3)
  await p.close()
  console.log('Photo selection, branch context, failure cache')
}

try {
  for (const width of [1440, 390]) await navigation(width)
  await photos()
  for (const width of [320, 390, 430, 768, 960, 1440, 1920]) await matrix(width)
  assert.deepEqual(errors, [])
} finally { await browser.close() }
