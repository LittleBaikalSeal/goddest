// Read-only acceptance against the merged local catalogue. Never follow booking links.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { readFileSync } from 'node:fs'
import { pagePaths } from '../../shared/site-routes.mjs'

const origin = new URL(process.env.TEST_URL || 'http://127.0.0.1:5173').origin
assert.match(origin, /^http:\/\/127\.0\.0\.1:\d+$/)
async function get(path) {
  const response = await fetch(origin + '/api/v1/' + path)
  assert.equal(response.status, 200, path)
  return response.json()
}
const { services, redirects } = await get('catalogue')
const globalList = await get('prices')
const ids = items => items.map(item => item.id)
const prices = new Set(ids(globalList.items))
assert.equal(prices.size, globalList.items.length)
const service = slug => services.find(row => row.slug === slug)
const individual = async slug => (await get('services/' + slug + '/prices')).items
const spa = await individual('spa')
assert.equal(spa.length, 26)
assert.equal(new Set(ids(spa)).size, 26)
assert.equal(service('spa').amount, 445000)
assert.equal(service('spa').priceFrom, true)
const hair = await individual('hair-removal')
assert.equal(hair.length, 65)
assert.equal(service('hair-removal').amount, 60000)
assert.equal(service('hair-removal').priceFrom, true)
const fillers = await individual('injections')
assert.equal(fillers.length, 194)
const pdrn = await individual('pdrn')
assert.equal(pdrn.length, 12)
assert.equal(new Set(ids(pdrn)).size, pdrn.length)
assert(pdrn.every(item => prices.has(item.id) && ids(fillers).includes(item.id)))
assert(fillers.some(item => item.priceKind === 'alternatives'))
const acne = await individual('acne')
assert(acne.length === 35 && new Set(ids(acne)).size === acne.length)
const consultations = await individual('consultations')
assert.equal(consultations.length, 10)
assert.equal(service('consultations').specialistIds.length, 3)
for (const [slug, amount] of [
  ['integrative', 600000], ['online-integrative', 600000], ['expert', 350000],
  ['cosmetologist-integrative', 250000], ['initial-yakubovskaya', 200000],
  ['follow-up-yakubovskaya', 150000], ['initial', 150000],
  ['follow-up', 100000], ['cosmetologist', 50000], ['massage', 0],
]) {
  const redirect = redirects.find(r => r.slug === slug)
  assert.equal(redirect.targetSlug, 'consultations', slug)
  const tariff = consultations.find(item => item.id === redirect.priceItemId)
  assert.equal(tariff.options[0]?.amount, amount, slug)
  assert.equal(service(slug), undefined, slug)
}
assert.equal(service('consultations').cataloguePriceItemId, redirects.find(r => r.slug === 'integrative').priceItemId)
assert.equal(service('consultations').catalogueAmount, 600000)
const rsl = (await individual('body-contouring')).find(item => /RSL/i.test(item.title) && (item.durationMin === 60 || /60/.test(item.title)))
assert(rsl && globalList.items.find(item => item.id === rsl.id).placements.length > 1 && ids(await individual('hardware')).includes(rsl.id))
assert.equal(services.filter(s => prices.has(s.id)).length, 0)
const widths = [320, 390, 430, 768, 960, 1024, 1440, 1920]
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
const errors = []
const context = await browser.newContext({ reducedMotion: 'reduce' })
context.setDefaultTimeout(15000)
context.on('weberror', event => errors.push(event.error().message))
const page = await context.newPage()
await context.route('**/*', route => {
  const request = route.request()
  return request.url().startsWith(origin + '/') && request.method() === 'GET' ? route.continue() : route.abort()
})
const table = page.locator('[aria-label="Цены"] .price-table')
const rows = table.locator('li')
const query = page.getByLabel('Найти услугу в прайсе')
const hero = page.locator('.consultation-hero')
const slide = hero.locator('.consultation-card[data-slide-id]')
const bookingUrl = new URL('https://клиника.богиня73.рф/book').href
const size = width => page.setViewportSize({ width, height: 980 })
async function open(path, target = page) {
  await target.goto(origin + path, { waitUntil: 'domcontentloaded' })
  await target.locator('main').waitFor()
  await target.evaluate(() => document.fonts.ready)
  assert.doesNotMatch(await target.locator('main').innerText(), /Не удалось загрузить|Страница не найдена/i, path)
}
async function inspectTable() {
  await rows.first().waitFor()
  const data = await rows.evaluateAll(nodes => nodes.map(node => {
    const rect = node.getBoundingClientRect()
    const children = [...node.querySelectorAll('img, .price-table-label, .price-table-value, a, del')].flatMap(element => [...element.getClientRects()])
    return {
      id: node.dataset.priceId,
      inside: children.every(c => c.left >= -1 && c.right <= innerWidth + 1 && c.top >= rect.top - 1 && c.bottom <= rect.bottom + 1),
      overflow: [...node.querySelectorAll('p, .price-table-value, .price-meta, small')].some(el => el.clientWidth && el.scrollWidth > el.clientWidth + 1),
      actions: [...node.querySelectorAll('button,a')].map(a => a.href),
    }
  }))
  for (const row of data) {
    assert(row.inside && !row.overflow, JSON.stringify([page.viewportSize(), page.url(), row]))
    assert.deepEqual(row.actions, [bookingUrl])
  }
  assert.equal(new Set(ids(data)).size, data.length)
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false)
  return ids(data)
}

async function serviceFilters(width) {
  await size(width)
  const filters = page.locator('#prices [aria-label="Категории услуг"] button')
  const active = () => filters.evaluateAll(nodes => nodes.filter(b => b.ariaPressed === 'true').map(b => b.textContent))
  const path = 'services/pdrn/prices'
  const { categories } = await get(path)
  const [root] = categories.filter(c => !c.parentId)
  await open('/services/pdrn')
  const initial = await inspectTable()
  assert.deepEqual(await filters.allTextContents(), [root.title])
  assert.deepEqual(await active(), [root.title])
  await filters.click()
  assert.deepEqual(await inspectTable(), initial)
  await query.fill(pdrn[0].title)
  assert.deepEqual(await active(), [root.title])
  await query.fill('')
  assert.deepEqual(await active(), [root.title])
  assert.deepEqual(await inspectTable(), initial)

  // Change only the data on the same route. A child is not another filter.
  const other = { ...root, id: 'other', title: 'Вторая категория' }
  const child = { ...root, id: 'child', parentId: root.id, title: 'Подраздел' }
  const items = [child, other].map((c, i) => ({
    ...pdrn[i], title: 'Тест', medicalCode: '', description: '', durationMin: null, image: null,
    placements: [{ categoryId: c.id, position: 0 }],
  }))
  const pattern = '**/api/v1/' + path
  await page.route(pattern, route => route.fulfill({ json: { categories: [root, child, other], items } }))
  await open('/services/pdrn')
  assert.deepEqual(await inspectTable(), ids(items))
  assert.deepEqual(await filters.allTextContents(), ['Все', root.title, other.title])
  assert.deepEqual(await active(), ['Все'])
  if (width >= 1280) {
    const aligned = await table.locator('.price-row').evaluateAll(nodes => nodes.every(node => {
      const row = node.getBoundingClientRect()
      const children = [...node.querySelectorAll('.price-table-label, .price-table-value, a')].map(e => e.getBoundingClientRect())
      return Math.abs(row.height - Math.max(...children.map(r => r.height))) < 1 &&
        children.every(r => Math.abs(r.top + r.height / 2 - row.top - row.height / 2) < 1)
    }))
    assert(aligned, 'Compact rows should fit their content and share a vertical centre')
  }
  await filters.last().click()
  assert.deepEqual(await inspectTable(), [items[1].id])
  await filters.first().click()
  assert.deepEqual(await inspectTable(), ids(items))
  await page.unroute(pattern)
}

async function matrix(width) {
  await size(width)
  await open('/services/spa')
  const cost = page.locator('.treatment-price, .procedure-hero .detail-hero-actions p, .procedure-mobile .consultation-price')
  assert.match(await cost.innerText(), /от\s+4\s450\s*₽/i)
  const seen = []
  do {
    seen.push(...await inspectTable())
    const next = page.locator('.service-prices').getByLabel('Следующая страница')
    if (!await next.isEnabled()) break
    await next.click()
  } while (seen.length <= spa.length)
  assert.deepEqual(seen, ids(spa))
  await query.fill('Сакура')
  assert.equal((await inspectTable()).length, 1)
  assert.equal((await table.innerText()).match(/95\s*мин/gi)?.length, 1)
  assert.match(await cost.innerText(), /от\s+4\s450\s*₽/i)
  await open('/services/hair-removal')
  assert.match(await cost.innerText(), /от\s+600\s*₽/i)
  await inspectTable()
  assert.equal(await page.locator('#prices [role=group] button').count(), 1)
  assert.equal(await page.locator('#prices [role=group] button').getAttribute('aria-pressed'), 'true')
  const choose = pattern => page.getByRole('button', { name: pattern }).first().click()
  await choose(/Лазерная эпиляция/i)
  assert.equal(await page.locator('#prices [role=group]').count(), 1)
  assert.equal(await page.locator('#prices button').filter({ hasText: /^Диодный лазер$/i }).count(), 0)
  assert.equal(await table.locator('h3').count(), 0)
  await query.fill('диодный')
  await table.locator('.price-row').first().waitFor()
  assert.equal(await page.locator('.service-prices .pagination [aria-current]').innerText(), '01')
  await inspectTable()
  await open('/services')
  await query.fill('A14.01.013')
  const latin = await inspectTable()
  await query.fill('А14.01.013')
  assert.deepEqual(await inspectTable(), latin)
  await page.locator('.service-prices').getByLabel('Страница 2', { exact: true }).click()
  const page2 = await inspectTable()
  assert.notDeepEqual(latin, page2)
  assert.deepEqual(await slide.locator('a,button').evaluateAll(nodes => nodes.map(n => n.href)), [bookingUrl])
  const initial = await slide.getAttribute('data-slide-id')
  for (let i = 0; i < 2 && initial === await slide.getAttribute('data-slide-id'); i++) await hero.press('ArrowRight')
  const after = await slide.getAttribute('data-slide-id')
  assert.notEqual(after, initial)
  assert.deepEqual(await inspectTable(), page2)
  assert.equal(await query.inputValue(), 'А14.01.013')
  await query.fill('A14.01.013 ')
  assert.deepEqual(await inspectTable(), latin)
  await query.fill('')
  await choose(/Контурная пластика/i)
  assert.equal(await slide.getAttribute('data-slide-id'), after)
  await inspectTable()
  await query.fill('Collapro 30')
  const actual = table.locator('li').filter({ hasText: /Коллаген рыбный/i }).first()
  assert.match(await actual.locator('.price-table-value').textContent(), /16\s000\s*\/\s*18\s000\s*₽/)
  assert.equal(await actual.locator('del').count(), 0)
  await inspectTable()
  const compound = table.locator('li').filter({ has: page.locator('del') }).first()
  await query.fill('42 000')
  await inspectTable()
  await query.fill('xxx-нет-предложения')
  await page.getByText('Услуги не найдены.').waitFor()
  assert.equal(await slide.getAttribute('data-slide-id'), after)
  await open('/prices')
  await query.fill('Аура')
  await inspectTable()
  // The new workbook supersedes demo discounts. Keep exercising a full
  // discounted pair independently of the current published catalogue.
  const source = globalList.items.find(item => /Collapro 30/.test(item.title) && /Коллаген рыбный/i.test(item.title))
  assert.equal(source.priceKind, 'alternatives')
  const long = { ...source, options: [
    { ...source.options[0], amount: 1500000, oldAmount: 1600000 },
    { ...source.options[1], amount: 1800000, oldAmount: 1800000 },
  ], title: 'Наименование '.repeat(45) + 'Я'.repeat(100), isNew: true,
    placements: [{ categoryId: globalList.categories[0].id, position: 0 }], medicalCode: 'А'.repeat(64) }
  await page.route('**/api/v1/prices', route => route.fulfill({ json: { categories: globalList.categories, items: [long] } }))
  await open('/prices')
  await table.locator('del').waitFor()
  assert.match(await compound.locator('.price-table-value').textContent(), /15\s000\s*\/\s*18\s000\s*₽/)
  assert.match(await compound.locator('del').textContent(), /16\s000\s*\/\s*18\s000\s*₽/)
  await inspectTable()
  const current = compound.locator('.price-table-value > span')
  assert(await current.evaluate(el => {
    const text = el.firstChild
    const range = document.createRange()
    range.setStart(text, text.length - 3)
    range.setEnd(text, text.length)
    return range.getClientRects().length === 1
  }), 'Currency symbol must remain with the current amount')
  await page.unroute('**/api/v1/prices')
  console.log('price layout, selection, carousel and search', width)
}

async function groups(width) {
  await size(width)
  const { categories, items } = await get('services/hair-removal/prices')
  const diode = categories.find(c => c.title === 'Диодный лазер')
  const children = categories.filter(c => c.parentId === diode.id)
  const expected = items.filter(item => item.placements.some(p => children.some(c => c.id === p.categoryId)))
  assert.equal(expected.length, 13)
  async function collect(expectedRows, size) {
    const seen = []
    do {
      const current = await inspectTable()
      assert.equal(current.length, Math.min(size, expectedRows.length - seen.length))
      assert.equal(await table.locator('h3, .price-section, li > :not(.price-row)').count(), 0)
      seen.push(...current)
      const next = page.locator('.service-prices').getByLabel('Следующая страница')
      if (!await next.count() || !await next.isEnabled()) break
      await next.click()
    } while (seen.length <= expectedRows.length)
    assert.deepEqual(seen, ids(expectedRows))
  }
  for (const path of ['/services', '/services/hair-removal', '/prices']) {
    await open(path)
    await query.fill('диодный')
    const count = path === '/prices' ? Infinity : width >= 960 ? 8 : path === '/services' ? 3 : 4
    await collect(expected, count)
    if (path === '/prices') {
      await query.fill('лазерная эпиляция')
      await collect(items, Infinity)
      await query.fill('Комплексы для мужчин')
      assert.equal((await inspectTable()).length, 5)
    }
  }
  // Omit the method in the names so a title-only search cannot pass.
  const neutral = items.map(item => ({ ...item, title: 'Зона', medicalCode: '' }))
  await page.route('**/api/v1/prices', route => route.fulfill({ json: { categories, items: neutral } }))
  await open('/prices')
  await query.fill('диодный')
  await collect(expected, Infinity)
  await query.fill('лазерная эпиляция')
  await collect(items, Infinity)
  await page.unroute('**/api/v1/prices')
  await open('/services/hair-removal?priceCategory=' + diode.id + '#prices')
  await table.locator('.price-row[data-price-target]:focus').waitFor()
  assert.equal(Number(await page.locator('#prices .pagination [aria-current]').innerText()), width >= 960 ? 7 : 14)
  assert.equal(await table.locator('.price-row[data-price-target] .price-table-label p').textContent(), expected[0].title)
  await query.fill('диодный')
  assert.equal(await page.locator('#prices .pagination [aria-current]').innerText(), '01')
  await open('/services/body-contouring')
  await collect(await individual('body-contouring'), width >= 960 ? 8 : 4)
  await page.locator('#prices').getByRole('button', { name: 'Коррекция фигуры', exact: true }).click()
  assert.equal(await table.getByText('Коррекция фигуры', { exact: true }).count(), 0)
  await table.getByText(/RSL-скульптурирование 30 мин/i).first().waitFor()
  console.log('Search, group continuation, pagination and deep link', width)
}

async function allRoutes() {
  const paths = ['/', ...Object.values(pagePaths)]
  for (const group of ['services', 'articles', 'equipment', 'specialists', 'promotions', 'loyalty']) {
    const entries = group === 'services' ? services : group === 'loyalty' ? (await get(group)).offers : (await get(group)).items
    for (const entry of entries) paths.push('/' + group + '/' + (entry.slug ?? entry.id))
  }
  const jobs = readFileSync(new URL('../src/features/jobs/data.ts', import.meta.url), 'utf8')
  for (const [, slug] of jobs.matchAll(/slug: '([a-z0-9-]+)'/g)) paths.push('/jobs/' + slug)
  for (const width of [390, 1920]) {
    // Limit the lifetime of a renderer on image-heavy routes.
    let tab
    for (const [index, path] of paths.entries()) {
      if (index % 6 === 0) {
        await tab?.close()
        tab = await context.newPage()
        await tab.setViewportSize({ width, height: 980 })
      }
      await open(path, tab).catch(error => { throw new Error(width + ' ' + path, { cause: error }) })
      if (path.startsWith('/services/')) {
        const slug = path.split('/').pop()
        const actual = tab.locator('.treatment-copy h2, .procedure-hero h1, .procedure-mobile .consultation-text h2')
        assert.equal(await actual.first().textContent(), slug === 'acne' ? service(slug).title : service(slug).cardTitle || service(slug).title, path)
      }
    }
    await tab.close()
    await size(width)
    await page.goto(origin + '/services/' + spa[0].id)
    await page.getByText('Страница не найдена', { exact: false }).first().waitFor()
    console.log(paths.length, 'routes and missing tariff page', width)
  }
}
try {
  for (const width of [390, 768, 1920]) await serviceFilters(width)
  for (const width of [1440, 390]) await groups(width)
  for (const width of widths) await matrix(width)
  await page.route('**/api/v1/prices', route => route.fulfill({ status: 503 }))
  await page.goto(origin + '/prices')
  await page.getByText('Повторить').waitFor()
  await page.unroute('**/api/v1/prices')
  await page.getByText('Повторить').click()
  await inspectTable()
  await page.route('**/api/v1/prices', route => route.fulfill({ json: { categories: [], items: [] } }))
  await page.goto(origin + '/prices')
  await page.getByText('Прайс пока пуст.').waitFor()
  await page.unroute('**/api/v1/prices')
  if (process.argv.includes('--routes')) await allRoutes()
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
