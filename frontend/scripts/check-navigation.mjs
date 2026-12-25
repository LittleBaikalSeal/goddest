import assert from 'node:assert/strict'
import { chromium } from 'playwright'

const base = new URL(process.env.TEST_URL || 'http://127.0.0.1:5173/')
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
const image = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100"/>')
const massage = {
  slug: 'massage-ulyanovsk', id: 'm', categoryId: 'c', title: 'Массаж в Ульяновске', cardTitle: 'Массаж',
  amount: null, oldAmount: null, homePosition: 0, equipmentIds: [], specialistIds: [], summary: 'Описание массажа', cardImage: image, details: [],
}
const consultation = { ...massage, homePosition: null, slug: 'massage', id: 'other', title: 'Консультация массажиста' }
const schedule = start => Object.fromEntries(Array.from({ length: 7 }, (_, index) => [index + 1, [[start, '20:00']]]))
const branch = {
  id: 'one', slug: 'ablukova', address: 'Клиника 1', phone: '+70000000000', hours: schedule('10:00'),
  mapUrl: 'https://example.org/', mapOid: '1', directions: [], interiorPhotos: [],
}
const article = {
  id: 'one', title: 'Статья', slug: 'test', description: 'Описание', published: '2026-01-02',
  image, cover: image, pinned: false, video: null, preview: null, next: null, author: null,
  sections: [{ title: 'Раздел', blocks: [{kind: 'text', text: 'Полный текст'}] }],
}

async function check(width) {
  const page = await browser.newPage({ viewport: { width, height: 844 }, reducedMotion: 'reduce' })
  page.setDefaultTimeout(6000)
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  let branches = [branch]
  let services = [massage, consultation]
  let pending
  await page.route('**/*', async route => {
    const url = new URL(route.request().url())
    if (url.origin !== base.origin || route.request().method() !== 'GET') return route.abort()
    if (!url.pathname.startsWith('/api/')) return route.continue()
    const path = url.pathname.slice('/api/v1/'.length)
    if (path === 'catalogue') {
      await pending
      return route.fulfill({ json: { services, 'service-categories': [{ id: 'c', title: 'Категория' }] } })
    }
    if (path === 'prices' || path.endsWith('/prices')) return route.fulfill({ json: { categories: [], items: [] } })
    if (path === 'branches') return route.fulfill({ json: { items: branches } })
    if (path === 'articles/test') return route.fulfill({ json: article })
    if (path === 'articles') return route.fulfill({ json: { items: [article], pinned: null, total: 1 } })
    if (path === 'reviews') return route.fulfill({ json: { items: [{
      id: 'r', author: 'Тест', branch: branch.address, branchId: branch.id, date: '2026-01-02', isDemo: true,
      photos: [], serviceIds: [], specialistIds: [], text: 'Только для проверки', rating: 5, source: 'yandex',
    }] } })
    return route.fulfill({ json: { items: [] } })
  })
  const go = path => page.goto(new URL(path, base).href, { waitUntil: 'domcontentloaded' })
  const footer = page.locator('footer')
  const link = footer.getByRole('link', { name: 'Массаж', exact: true })
  const inViewport = selector => page.waitForFunction(s => {
    const rect = document.querySelector(s)?.getBoundingClientRect()
    return rect && rect.top < innerHeight && rect.bottom > 0 && scrollY > 0
  }, selector)

  await go('/prices')
  assert.equal(await link.getAttribute('href'), '/services/massage-ulyanovsk')
  await link.click()
  await page.getByRole('heading', { name: massage.title, exact: true }).waitFor()
  await page.getByRole('link', { name: 'Подробнее', exact: true }).click()
  await inViewport('#service-info')
  await page.locator('#service-info > details[open]').waitFor()
  services = [consultation]
  await go('/services/massage')
  await page.getByRole('heading', { name: consultation.title, exact: true }).waitFor()
  assert.equal(await link.count(), 0)
  const catalogue = page.waitForResponse('**/api/v1/catalogue')
  await go('/prices')
  await catalogue
  await page.getByText('Прайс пока пуст.').waitFor()
  assert.equal(await link.count(), 0)
  services = [massage, consultation]

  // Mount the section only after the home page and its other sections are visible.
  const gate = Promise.withResolvers()
  pending = gate.promise
  await go('/#services')
  await page.locator('#articles').waitFor()
  assert.equal(await page.locator('#services').count(), 0)
  gate.resolve()
  await inViewport('#services')
  const next = Promise.withResolvers()
  pending = next.promise
  await go('/?same-document')
  await page.locator('#articles').waitFor()
  await page.evaluate(() => new Promise(resolve => {
    window.addEventListener('hashchange', () => resolve(), { once: true })
    location.hash = 'services'
  }))
  next.resolve()
  await inViewport('#services')
  await go('/articles/test#section-1')
  await inViewport('#section-1')
  console.log(width, 'footer, delayed section and article/service anchors OK')

  const hours = footer.getByText(/Время работы/i)
  const second = { ...branch, id: 'two', slug: 'second', address: 'Клиника 2' }
  branches = [branch, second]
  await go('/contacts')
  await page.locator('.clinic-directions').waitFor()
  assert.match(await hours.textContent(), /пн–вс 10:00 – 20:00/)
  assert.equal(await page.locator('.clinic-rating, .clinic-directions a[href="/reviews"]').count(), 0)
  assert.doesNotMatch(await page.locator('.clinic-directions').innerText(), /отзыв/i)
  branches = [branch, { ...second, hours: schedule('11:00') }]
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
  await hours.waitFor({ state: 'detached' })
  await page.locator('.clinic-info').getByRole('button', { name: second.address }).click()
  await page.locator('.clinic-hours').getByText(/11:00/).waitFor()
  for (const list of [
    [branch, { ...second, hours: null }],
    [{ ...branch, hours: schedule('30:00') }],
    [{ ...branch, hours: schedule('21:00') }],
    [],
  ]) {
    branches = list
    const response = page.waitForResponse('**/api/v1/branches')
    await go('/contacts')
    await response
    await footer.waitFor()
    if (list.length) await page.locator('.clinic-directions').waitFor()
    assert.equal(await hours.count(), 0)
    if (list.length === 1) assert.equal(await page.locator('.clinic-hours dt').count(), 1)
  }
  console.log(width, 'common, different, missing hours and no verified rating OK')

  await go('/jobs/chief-doctor')
  const hero = page.locator('.job-hero')
  const summary = page.locator('.job-detail details > summary')
  await hero.locator('img').first().evaluate(img => img.decode())
  await page.evaluate(() => document.fonts.ready)
  const before = await hero.boundingBox()
  await summary.focus()
  await page.keyboard.press('Enter')
  const full = page.locator('.job-detail details[open] .info-row-details')
  await full.waitFor()
  assert.match(await full.textContent(), /организовать эффективную работу медицинского учреждения/)
  assert.equal((await hero.boundingBox()).height, before.height)
  assert.ok(await full.evaluate(node => node.scrollWidth <= node.clientWidth))
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  await summary.click()
  assert.equal(await full.count(), 0)
  assert.deepEqual(errors, [])
  await page.close()
  console.log(width, 'vacancy description and hero OK')
}

try {
  for (const width of [390, 1440, 320]) await check(width)
} finally {
  await browser.close()
}
