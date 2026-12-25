import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { chromium } from 'playwright'

const base = new URL(process.env.TEST_URL ?? 'http://127.0.0.1:5173/')
const browser = await chromium.launch()
after(() => browser.close())

const person = {
  id: 'one', surname: 'Первая', given: 'Анна', portrait: '/api/v1/media/specialists/one.webp',
  video: null, tags: [], description: '', portraitWidth: 1, faceCenter: 50,
}
const first = {
  id: 'first', author: 'Анна', text: 'Спасибо', date: '2026-01-02', source: 'manual', rating: 5,
  specialistIds: [person.id], serviceIds: [], photos: [], branch: '', branchId: null,
}
const second = {
  ...first, id: 'second', author: 'Дарья', date: '2026-01-02T00:00:00Z', specialistIds: [],
  publishedAt: '2026-01-03T12:00:00Z',
}

async function open(t, path, width, mocks) {
  const page = await browser.newPage({
    viewport: { width, height: 900 }, reducedMotion: 'reduce', serviceWorkers: 'block',
    timezoneId: width === 390 ? 'Europe/Ulyanovsk' : 'America/New_York',
  })
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  page.setDefaultTimeout(8000)
  t.after(async () => {
    await page.close()
    assert.deepEqual(errors, [])
  })
  await page.route('**/*', route => {
    const url = new URL(route.request().url())
    if (url.origin !== base.origin || route.request().method() !== 'GET') return route.abort()
    if (!url.pathname.startsWith('/api/')) return route.continue()
    const mock = mocks[url.pathname.slice('/api/v1/'.length)]
    if (mock) return mock(route, url.searchParams)
    if (url.pathname === '/api/v1/catalogue') return route.fulfill({ json: { services: [], 'service-categories': [] } })
    return route.fulfill({ json: { items: [] } })
  })
  await page.goto(new URL(path, base).href)
  return page
}

test('P0.1 — null, absent and string publication times, invalid records, retry and empty list', async t => {
  let items = [{ ...first, publishedAt: null }, second, { ...first, id: 'third', date: 'вчера' }]
  const page = await open(t, '/reviews', 1440, { reviews: route => route.fulfill({ json: { items } }) })
  const grid = page.locator('.review-catalogue')
  await page.locator('.review-catalogue[aria-busy=false]').waitFor()
  assert.equal(await grid.locator('time').count(), 3)
  assert.equal(await grid.locator('time').last().textContent(), 'вчера')
  for (const invalid of [{ publishedAt: 123 }, { rating: 6 }]) {
    items = [first, { ...second, ...invalid }]
    await page.reload()
    await grid.getByText('Не удалось обновить отзывы.', { exact: false }).waitFor()
    assert.equal(await grid.locator('.review-tile').count(), 0)
  }
  items = []
  await grid.getByRole('button', { name: 'Повторить' }).click()
  await grid.getByText('Отзывы не найдены.').waitFor()
})

for (const width of [1440, 390]) {
  test(`P0.2 — calendar date and local timestamp at ${width}px`, async t => {
    const page = await open(t, '/reviews', width, {
      reviews: route => route.fulfill({ json: { items: [first, second] } }),
    })
    const dates = page.locator('.review-tile time')
    await dates.nth(1).waitFor()
    assert.deepEqual(await dates.allTextContents(), ['02.01.2026', width === 390 ? '02.01.2026' : '01.01.2026'])
    await page.locator('.review-open').first().click()
    assert.equal(await page.locator('dialog[open] time').textContent(), '02.01.2026')
  })

  test(`P0.5 — preserve specialist on failure and clear on successful removal at ${width}px`, async t => {
    let response = { json: { items: [person] } }
    const page = await open(t, '/reviews', width, {
      reviews: route => route.fulfill({ json: { items: [first, second] } }),
      specialists: route => route.fulfill(response),
    })
    const filter = page.getByRole('combobox', { name: 'Специалист' })
    const cards = page.locator('.review-tile')
    await cards.nth(1).waitFor()
    await filter.selectOption(person.id)
    assert.equal(await cards.count(), 1)

    async function refresh(next) {
      response = next
      const loaded = page.waitForResponse('**/api/v1/specialists')
      await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
      await (await loaded).finished()
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
    }

    await refresh({ status: 503 })
    assert.equal(await filter.inputValue(), person.id)
    assert.equal(await cards.count(), 1)
    await refresh({ json: { items: [] } })
    await filter.locator('option[value=one]').waitFor({ state: 'detached' })
    assert.equal(await filter.inputValue(), '')
    assert.equal(await cards.count(), 2)
    await refresh({ json: { items: [person] } })
    await filter.locator('option[value=one]').waitFor({ state: 'attached' })
    assert.equal(await filter.inputValue(), '')
    assert.equal(await cards.count(), 2)
  })
}

function card(id) {
  const image = 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32"/>'
  return {
    id, slug: id, title: id, description: 'Статья', published: '2026-01-02',
    image, cover: image, pinned: false, video: null, preview: null,
  }
}

test('P0.6 — shrink three pages to two, then to one, and re-fetch the last page', async t => {
  let total = 9
  const requests = []
  const page = await open(t, '/articles', 1440, {
    articles: (route, params) => {
      const number = Number(params.get('page'))
      requests.push(number)
      const items = Array.from({ length: total }, (_, i) => card(`item-${i + 1}`))
      return route.fulfill({ json: { items: items.slice((number - 1) * 4, number * 4), total, pinned: null } })
    },
  })
  const next = number => page.getByRole('button', { name: `Страница ${number}`, exact: true })
  await next(3).waitFor()
  total = 5
  await next(3).click()
  await page.getByText('item-5').waitFor()
  assert.deepEqual(requests.slice(-2), [3, 2])
  assert.equal(await next(2).getAttribute('aria-current'), 'page')
  await next(1).click()
  await next(2).waitFor()
  total = 4
  await next(2).click()
  await page.getByText('item-1').waitFor()
  assert.deepEqual(requests.slice(-2), [2, 1])
  assert.equal(await page.locator('.article-list .pagination').count(), 0)
})

for (const width of [1440, 390]) {
  test(`P0.6 — loading, superseded search, sorting and empty results at ${width}px`, async t => {
    const pending = Promise.withResolvers()
    let defaultTitle = 'start'
    const page = await open(t, '/articles', width, {
      articles: async (route, params) => {
        const q = params.get('q')
        const title = q || defaultTitle
        if (title === 'slow' || title === 'updated') await pending.promise
        if (q === 'error') return route.fulfill({ status: 503 })
        const items = q === 'empty' ? [] : [card(`${title}-${params.get('sort')}`)]
        await route.fulfill({ json: { items, total: items.length, pinned: null } })
      },
    })
    const search = page.getByRole('searchbox')
    await page.getByText('start-newest').waitFor()
    const requested = page.waitForRequest('**/api/v1/articles?q=slow&*')
    await search.fill('slow')
    const slow = await requested
    try {
      assert.equal(await page.locator('.article-list h3').count(), 0)
      await page.getByText('Загрузка…').waitFor()
      const cancelled = page.waitForEvent('requestfailed', request => request === slow)
      defaultTitle = 'updated'
      await search.clear()
      await cancelled
      assert.equal(await page.getByText('start-newest').count(), 0)
    } finally {
      pending.resolve()
    }
    await page.getByText('updated-newest').waitFor()
    await search.fill('ready')
    await page.getByText('ready-newest').waitFor()
    if (width === 390) await page.getByRole('button', { name: 'Сначала старые' }).click()
    else await page.locator('.article-sort select').selectOption('oldest')
    await page.getByText('ready-oldest').waitFor()
    assert.equal(await search.inputValue(), 'ready')
    await search.fill('error')
    await page.getByText('Не удалось загрузить публикации.').waitFor()
    assert.equal(await page.locator('.article-list h3').count(), 0)
    await search.fill('empty')
    await page.getByText('Статьи не найдены.').waitFor()
    assert.equal(await page.locator('.article-list h3').count(), 0)
  })
}
