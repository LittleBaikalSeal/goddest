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
  test(`Clinic review source, branch and unrated feedback at ${width}px`, async t => {
    const sample = { ...first, fromClinicSite: true }
    const items = [sample, { ...sample, id: 'address', branch: 'Филиал на площади', branchId: 'branch', rating: null },
      { ...sample, id: 'demo', isDemo: true, rating: 1 }]
    const mocks = {
      reviews: route => route.fulfill({ json: { items } }),
      specialists: route => route.fulfill({ json: { items: [person] } }),
    }
    const page = await open(t, '/reviews', width, mocks)
    const cards = page.locator('.review-catalogue .review-author-copy')
    await cards.first().waitFor()
    assert.equal(await cards.first().locator('p').count(), 0)
    assert.equal(await cards.nth(1).locator('p').textContent(), 'Филиал на площади')
    assert.equal(await page.getByText('Сайт клиники', {exact:true}).count(), 0)
    await page.goto(new URL('/specialists', base).href)
    const rating = page.locator('.specialist-reviews')
    assert.equal(await rating.locator('.specialist-review-count').textContent(), '2 отзыва')
    assert.equal(await rating.locator('.linked-rating > span').first().textContent(), '5,0')
  })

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

for (const width of [320, 1440]) {
  test(`Inline videos open on demand between article blocks at ${width}px`, async t => {
    const article = {
      ...card('inline'), author: null, next: null, video: null,
      sections: [{ title: 'Раздел', blocks: [
        { kind: 'text', text: 'Начало' },
        { kind: 'video', url: '/inline.mp4', cover: null },
        { kind: 'image', url: person.portrait, alt: 'Иллюстрация' },
        { kind: 'video', url: 'https://vkvideo.ru/video-23_45', cover: null },
        { kind: 'text', text: 'Конец' },
      ] }],
    }
    const page = await open(t, '/articles/inline', width, {
      'articles/inline': route => route.fulfill({ json: article }),
    })
    const previews = page.locator('.publication-clip')
    await previews.first().waitFor()
    assert.equal(await previews.count(), 2)
    assert.equal(await page.locator('.publication-row p + button + img[alt="Иллюстрация"] + button + p').textContent(), 'Конец')
    assert.equal(await page.locator('iframe, video').count(), 0)
    await page.route('**/inline.mp4', route => route.fulfill({
      path: new URL('../../backend/test/fixtures/review.mp4', import.meta.url).pathname, contentType: 'video/mp4',
    }))
    await page.route('https://vkvideo.ru/**', route => route.fulfill({ contentType: 'text/html', body: '<p>VK</p>' }))
    await previews.first().click()
    await page.waitForFunction(() => document.querySelector('.video-dialog video')?.videoWidth > 0)
    assert.equal(await page.locator('.video-dialog .video-frame, .video-dialog canvas').count(), 0)
    await page.keyboard.press('Escape')
    await page.locator('.video-dialog').waitFor({ state: 'detached' })
    assert.ok(await previews.first().evaluate(node => document.activeElement === node))
    await previews.last().click()
    await page.frameLocator('.video-dialog iframe').locator('p').waitFor()
    await page.getByRole('button', { name: 'Закрыть видео' }).click()
    await page.locator('.video-dialog').waitFor({ state: 'detached' })
    assert.equal(await page.locator('iframe, video').count(), 0)
  })

  test(`Article detail, video and unavailable publication at ${width}px`, async t => {
    const article = {
      ...card('detail'), author: null, next: null, video: '/clip.mp4',
      sections: [{ title: 'Сравнение', blocks: [
        { kind: 'text', text: 'Текст раздела' },
        { kind: 'note', heading: 'Важно', text: 'Пояснение' },
        { kind: 'table', columns: ['Метод', 'Длительность', 'Особенности'], rows: [['Первый', 'Час', 'Описание']] },
      ] }],
    }
    const page = await open(t, '/articles/detail', width, {
      'articles/detail': route => route.fulfill({ json: article }),
      'articles/hidden': route => route.fulfill({ status: 404 }),
    })
    await page.route('**/clip.mp4', route => route.fulfill({
      path: new URL('../../backend/test/fixtures/review.mp4', import.meta.url).pathname, contentType: 'video/mp4',
    }))
    await page.locator('.publication-image').waitFor()
    assert.equal(await page.locator('.publication-author').count(), 0)
    await page.getByText('Текст раздела').waitFor()
    await page.locator('aside').getByText('Пояснение').waitFor()
    assert.deepEqual(await page.locator('.publication-table td').allTextContents(), article.sections[0].blocks[2].rows[0])
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width)
    await page.locator('.publication-play').click()
    await page.waitForFunction(() => document.querySelector('.video-dialog[open] video')?.videoWidth > 0)
    await page.keyboard.press('Escape')
    await page.locator('.video-dialog').waitFor({ state: 'detached' })
    await page.goto(new URL('/articles/hidden', base).href)
    await page.getByRole('heading', { name: 'Страница не найдена' }).waitFor()
    assert.equal(await page.locator('.publication-summary').count(), 0)
  })

  test(`Booking uses published contacts, omits absent links and keeps external booking at ${width}px`, async t => {
    const branch = {
      id: 'one', slug: 'one', address: 'Первый адрес', mapUrl: 'https://example.org/map',
      phone: '8 (000) 000-00-01', extraPhones: ['+7 (000) 000-00-02'],
      hours: null, directions: [], interiorPhotos: [], maxUrl: 'https://max.ru/example', telegramUrl: 'https://t.me/example',
    }
    let items = [branch, { ...branch, id: 'two', slug: 'two', address: 'Второй адрес', extraPhones: [] }]
    const page = await open(t, '/articles', width, {
      articles: route => route.fulfill({ json: { items: [], total: 0, pinned: null } }),
      branches: route => route.fulfill({ json: { items } }),
    })
    const form = page.locator('#booking')
    await form.getByText('Второй адрес').waitFor()
    const hrefs = selector => form.locator(selector).evaluateAll(links => links.map(link => link.href))
    assert.deepEqual(await hrefs('a[href^="tel:"]'), ['tel:+70000000001', 'tel:+70000000002', 'tel:+70000000001'])
    assert.deepEqual(await hrefs('.booking-channels a'), [branch.maxUrl, branch.telegramUrl])
    assert.equal(await page.locator('a[href="#booking"]').count(), 0)
    assert.ok(await page.locator('a[href$="/book"]').count())
    items = [{ ...branch, maxUrl: null, telegramUrl: null }]
    await page.reload()
    await form.getByText('Первый адрес').waitFor()
    assert.equal(await form.locator('.booking-channels').count(), 0)
    items = []
    const refresh = page.waitForResponse('**/api/v1/branches')
    await page.reload()
    await refresh
    await form.locator('.booking-form').waitFor()
    assert.equal(await form.locator('address').count(), 0)
  })
}

test('Direct booking link follows a delayed list until the visitor scrolls', async t => {
  const delayed = Promise.withResolvers()
  const page = await open(t, '/articles#booking', 1920, {
    articles: async route => {
      await delayed.promise
      await route.fulfill({ json: { items: ['a','b','c','d'].map(card), total: 4, pinned: null } })
    },
  })
  const form = page.locator('#booking')
  await form.waitFor()
  await page.waitForFunction(() => Math.abs(document.querySelector('#booking').getBoundingClientRect().top) < 2)
  delayed.resolve()
  await page.locator('.article-list .publication').first().waitFor()
  await page.waitForFunction(() => Math.abs(document.querySelector('#booking').getBoundingClientRect().top) < 2)
  await page.keyboard.press('Home')
  await page.waitForFunction(() => window.scrollY === 0)
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
  assert.equal(await page.evaluate(() => window.scrollY), 0)
})
