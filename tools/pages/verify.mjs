import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import { join } from 'node:path'
import { chromium } from '../../frontend/node_modules/playwright/index.mjs'

const dir = process.argv[2]
const prefix = '/goddess-demo/'
const blocked = /x-amz-|previewAccess|secretKey|accessKey|\/api\/(?:admin|booking)|\/admin\/|localhost|127\.0\.0\.1|0\.0\.0\.0|BEGIN PRIVATE|ghp_|github_pat_/i
const internalUrl = /https?:\/\/(?:10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.|\[::1\]|minio\b|[^/\s"]+@)/i
const files = new Set()
const digest = createHash('sha256')

for (const name of fs.readdirSync(dir, { recursive: true }).sort()) {
  const path = join(dir, name)
  const stat = fs.lstatSync(path)
  assert(!stat.isSymbolicLink(), 'Unexpected symbolic link')
  if (stat.isDirectory()) continue
  assert(stat.isFile() && !name.startsWith('admin/'), 'Unexpected entry')
  assert(name === '.nojekyll' || !name.split('/').some(part => part.startsWith('.')), 'Hidden file')
  const bytes = fs.readFileSync(path)
  if (!/\.(?:webp|mp4|png|woff2|ttf)$/.test(name)) {
    assert(!blocked.test(bytes.toString()) && !internalUrl.test(bytes.toString()), 'Non-public content in ' + name)
  }
  files.add(prefix + name)
  digest.update(name + '\0').update(createHash('sha256').update(bytes).digest())
}
const json = fs.readFileSync(join(dir, 'data.json'), 'utf8')
const version = createHash('sha256').update(json).digest('hex').slice(0, 16)
const snapshot = JSON.parse(json, (key, value) => {
  assert(!/^(?:admin|sourceId|telegramId|deletedAt|revision|objectKey|token|password)$/i.test(key), 'Private field')
  return value
})
if (process.argv.includes('--publish')) {
  assert(!snapshot.reviews.items.some(review => review.isDemo), 'Rebuild without test reviews before publishing')
}
assert(files.has(prefix + '.nojekyll'))
const prices = new Set(snapshot.prices.items.map(row => row.id))
assert.equal(prices.size, snapshot.prices.items.length)
for (const service of snapshot.catalogue.services) {
  const { items } = snapshot['services/' + service.slug + '/prices']
  assert.equal(new Set(items.map(item => item.id)).size, items.length)
  assert(items.every(item => prices.has(item.id) && !item.slug))
}
for (const [, path] of JSON.stringify(snapshot).matchAll(/"(\/goddess-demo\/media\/[^"]+)"/g)) {
  assert(files.has(path), 'Missing public media')
}

// Intercept all requests before navigation. Never reach the real site or an external link.
const origin = 'http://127.0.0.1'
const fileFor = path => path.endsWith('/') ? path + 'index.html' : path
const browser = await chromium.launch()
try {
  const context = await browser.newContext({ serviceWorkers: 'block' })
  let page = await context.newPage()
  let visits = 0
  const errors = []
  context.on('weberror', event => errors.push(event.error().message))
  await context.route('**/*', route => {
    const url = new URL(route.request().url())
    if (url.origin !== origin) return route.abort()
    if (url.pathname === prefix + 'data.json' && url.searchParams.get('v') !== version) {
      errors.push('Unversioned or stale snapshot: ' + url.search)
      return route.abort()
    }
    const file = fileFor(url.pathname)
    if (!files.has(file) || route.request().method() !== 'GET') {
      errors.push('Unexpected request: ' + url.pathname)
      return route.abort()
    }
    return route.fulfill({ path: join(dir, file.slice(prefix.length)) })
  })
  const pages = ['', 'about', 'prices', 'equipment/neodymium', 'services', 'specialists', 'reviews', 'articles', 'promotions', 'loyalty', 'works', 'jobs', 'contacts']
  for (const [group, items] of [['services', snapshot.catalogue.services], ['articles', snapshot.articles.items]]) {
    if (items.length) pages.push(group + '/' + items[0].slug)
  }
  for (const { slug, services } of snapshot.equipment.items) {
    assert(files.has(prefix + 'equipment/' + slug + '/index.html'))
    for (const service of services) assert(files.has(prefix + 'services/' + service.slug + '/index.html'))
  }
  for (const { image } of snapshot.products.items) assert(files.has(image))
  for (const { id } of snapshot.specialists.items) {
    assert(files.has(prefix + 'specialists/' + id + '/index.html'))
    assert.equal(snapshot['specialists/' + id]?.id, id)
  }
  for (const { id, surname, given } of snapshot.specialists.items) {
    await check('specialists/' + id)
    assert.equal(await page.locator('.specialist-showcase').getAttribute('aria-label'), surname + ' ' + given)
  }
  for (const { slug } of snapshot.articles.items) {
    const key = 'articles/' + slug
    assert(files.has(prefix + key + '/index.html'), 'Missing article: ' + key)
    assert.equal(snapshot[key]?.slug, slug)
    const next = snapshot[key].next
    if (next) assert(files.has(prefix + 'articles/' + next.slug + '/index.html'))
  }
  // Release decoded images and WebGL resources between independent groups of pages.
  async function check(path) {
    if (++visits % 3 === 0) {
      const viewport = page.viewportSize()
      await page.close()
      page = await context.newPage()
      await page.setViewportSize(viewport)
    }
    if (visits % 10 === 0) console.log('Checked routes:', visits)
    await page.goto(origin + prefix + (path ? path + '/' : ''))
    await page.locator('main').waitFor({ state: 'attached', timeout: 5000 })
    const body = await page.locator('body').innerText()
    assert(body.length && !/Не удалось загрузить|Страница не найдена/i.test(body), 'Unresolved page: ' + path)
    for (const href of await page.locator('a[href]').evaluateAll(links => links.map(link => link.href))) {
      const url = new URL(href)
      if (url.origin === origin) assert(files.has(fileFor(url.pathname)), 'Broken link: ' + url.pathname)
    }
  }
  async function checkServiceReviews() {
    for (const service of snapshot.catalogue.services) {
      await check('services/' + service.slug)
      const rows = snapshot['services/' + service.slug + '/prices'].items
      if (rows.length) {
        const price = page.locator('.service-prices .price-table li').first()
        await price.waitFor({ timeout: 5000 })
        assert.equal(await price.locator('.price-table-label p').textContent(), rows[0].title)
        assert.equal(await price.locator('a,button').count(), 1)
      }
      if (!service.characteristics?.length && !service.composedHero) continue
      const photo = page.locator('.procedure-photo > img, .treatment-frame img')
      if (service.composedHero || await photo.count()) await photo.evaluate(image => image.decode())
      else continue
      const items = snapshot.reviews.items.filter(review => review.serviceIds.includes(service.id))
      const rating = page.locator('.service-reviews')
      if (!items.length) {
        assert.equal(await rating.count(), 0)
        continue
      }
      await rating.waitFor({ timeout: 5000 })
      const rated = items.filter(item => item.rating !== null)
      const expected = Math.round(Number((rated.reduce((sum, item) => sum + item.rating, 0) / rated.length).toFixed(12)) * 10) / 10
      assert.equal(await rating.locator('.review-stars').getAttribute('aria-label'), expected + ' из 5 звёзд')
      await rating.click()
      const cards = page.locator('dialog[open] .review-card')
      await cards.first().waitFor({ timeout: 5000 })
      assert.equal(await cards.count(), items.length)
      assert.equal(await cards.getByText('Тестовый отзыв', { exact: true }).count(), items.filter(item => item.isDemo).length)
      await page.keyboard.press('Escape')
    }
  }
  async function checkArticleLinks(mobile) {
    const { items, pinned } = snapshot.articles
    if (!items.length) return
    const articleUrl = slug => origin + prefix + 'articles/' + slug + '/'
    async function checkTitle(slug) {
      const title = await page.locator('.publication-summary h2').textContent({ timeout: 8000 })
      assert.equal(title, snapshot['articles/' + slug].title)
    }
    const first = items[0].slug
    await page.goto(articleUrl(first) + 'index.html')
    await checkTitle(first)
    const card = mobile ? '.mobile-carousel > div:not([inert]) a' : '.publication'
    const sources = []
    const unlinked = snapshot.equipment.items.find(machine => !machine.articleIds.length)
    if (unlinked) {
      await check('equipment/' + unlinked.slug)
      assert.equal(await page.locator('.related-articles').count(), 0)
    }
    for (const machine of snapshot.equipment.items) {
      if (machine.articleIds.length) sources.push(['equipment/' + machine.slug, '.related-articles ' + card, machine.articleIds])
    }
    const unlinkedService = snapshot.catalogue.services.find(service => !service.articleIds.length)
    if (unlinkedService) {
      await check('services/' + unlinkedService.slug)
      assert.equal(await page.locator('.related-articles').count(), 0)
    }
    for (const service of snapshot.catalogue.services) {
      if (service.articleIds.length) sources.push(['services/' + service.slug, '.related-articles ' + card, service.articleIds])
    }
    if (pinned) sources.push(['', '.article-pinned-link'], ['articles', '.article-pinned-link'])
    if (!pinned || items.length > 1) {
      sources.push(['', '.article-card[data-active=true] a'], ['articles', '.article-list ' + card])
    }
    for (const [source, selector, linked] of sources) {
      await check(source)
      const from = page.url()
      const link = page.locator(selector).first()
      const href = await link.getAttribute('href', { timeout: 8000 })
      const item = items.find(row => articleUrl(row.slug) === origin + href)
      assert(item, 'Incorrect article URL on ' + source + ': ' + href)
      if (linked) assert(linked.includes(item.id), 'Unrelated article on ' + source)
      await link.click({ timeout: 8000 })
      await page.waitForURL(articleUrl(item.slug), { timeout: 8000 })
      await checkTitle(item.slug)
      await page.reload()
      await checkTitle(item.slug)
      await page.goBack()
      assert.equal(page.url(), from)
      await link.waitFor({ timeout: 8000 })
    }
  }
  for (const path of pages) await check(path)
  async function checkShowcase(mobile) {
    await check('about')
    const first = snapshot.products.items[0]
    if (first) {
      const photo = page.locator(mobile ? '.about-product[aria-hidden=false] img' : '.about-care-product').first()
      await photo.scrollIntoViewIfNeeded({ timeout: 8000 })
      assert.equal(await photo.getAttribute('src'), first.image)
      await photo.evaluate(img => img.decode())
    }
    const [machine, next] = snapshot.equipment.items
    if (next) {
      await page.locator('.about-carousel-slide:not([inert]) .equipment-link').first().click({ timeout: 8000 })
      await page.waitForURL(origin + prefix + 'equipment/' + machine.slug + '/', { timeout: 8000 })
      await page.getByRole('button', { name: 'Следующий аппарат', exact: true }).click({ timeout: 8000 })
      await page.waitForURL(origin + prefix + 'equipment/' + next.slug + '/', { timeout: 8000 })
      await page.locator('[data-scene="' + next.slug + '"] img').first().evaluate(img => img.decode(), null, { timeout: 8000 })
    }
    const specialist = snapshot.specialists.items.find(row => snapshot['specialists/' + row.id].diplomas?.length)
    if (specialist) {
      await check('specialists/' + specialist.id)
      const image = page.locator('.about-diplomas .about-carousel-slide:not([inert]) img')
      await image.scrollIntoViewIfNeeded({ timeout: 8000 })
      assert.equal(await image.getAttribute('src'), snapshot['specialists/' + specialist.id].diplomas[0])
      await image.evaluate(img => img.decode())
    }
  }
  await checkServiceReviews()
  await checkShowcase(false)
  await checkArticleLinks(false)
  const vacancy = [...files].find(path => /^\/goddess-demo\/jobs\/[^/]+\/index.html$/.test(path))
  assert(vacancy, 'Expected a job detail page')
  await check(vacancy.slice(prefix.length, -'/index.html'.length))
  const form = page.locator('form[data-vacancy]')
  if (await form.count()) {
    await form.dispatchEvent('submit')
    await form.getByText('В демоверсии отправка заявок отключена.').waitFor({ timeout: 3000 })
  }
  await page.setViewportSize({ width: 390, height: 844 })
  await checkServiceReviews()
  await checkShowcase(true)
  await checkArticleLinks(true)
  await check('')
  for (const path of ['articles', 'reviews', 'contacts', 'works']) {
    await check(path)
    await page.locator('#booking .booking-form').waitFor()
    const booking = page.getByRole('link', { name: 'Записаться', exact: true })
    assert.equal(await booking.count(), 1, 'Expected one mobile booking link on ' + path)
    assert.equal(await booking.evaluate(link => link.href), new URL('https://клиника.богиня73.рф/book').href)
  }
  const [first, next] = snapshot.catalogue.services
  if (next) {
    await check('services/' + first.slug)
    await page.getByRole('button', { name: 'Следующая услуга', exact: true }).click({ timeout: 5000 })
    await page.waitForURL(origin + prefix + 'services/' + next.slug + '/', { timeout: 5000 })
  }
  // The working catalogue can be entirely opted out of the header. Exercise
  // a real published branch in memory without modifying the exported files.
  const priced = snapshot.catalogue.services.find(s => snapshot['services/' + s.slug + '/prices'].categories.length)
  if (priced) {
    const branch = snapshot['services/' + priced.slug + '/prices'].categories[0]
    const fixture = structuredClone(snapshot)
    Object.assign(fixture.catalogue.services.find(s => s.id === priced.id), {
      menuPosition: 0, menuCategories: [{ id: branch.id, title: branch.title }],
    })
    await page.route('**/data.json?*', route => {
      assert.equal(new URL(route.request().url()).searchParams.get('v'), version)
      return route.fulfill({ json: fixture })
    })
    const address = origin + prefix + 'services/' + priced.slug + '/'
    await page.goto(address + 'index.html')
    const stamp = await page.evaluate(() => performance.timeOrigin)
    await page.locator('.hero-menu-toggle').click()
    await page.locator('button[aria-controls="mobile-services"]').click()
    await page.locator('#mobile-services a[href="' + new URL(address).pathname + '"] + button').click()
    await page.locator('#mobile-services a[href*="priceCategory=' + branch.id + '"]').first().click()
    await page.waitForURL(address + '?priceCategory=' + branch.id + '#prices')
    assert.equal(await page.evaluate(() => performance.timeOrigin), stamp)
    const active = page.locator('#prices').getByRole('button', { name: branch.title, exact: true, pressed: true })
    await active.first().waitFor({ timeout: 5000 })
    await page.reload()
    await active.first().waitFor({ timeout: 5000 })
  }
  assert.deepEqual(errors, [])
  console.log('Checked desktop and mobile, files:', files.size)
  console.log('SHA256:', digest.digest('hex'))
} finally {
  await browser.close()
}
