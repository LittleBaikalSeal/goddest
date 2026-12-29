import assert from 'node:assert/strict'
import { chromium } from 'playwright'

const base = new URL(process.env.TEST_URL ?? 'http://127.0.0.1:5173/')
const mobile = { width: 390, height: 844 }
const desktop = { width: 1440, height: 960 }
const image = '/api/v1/media/branches/room.svg'
const category = { id: 'group', title: 'Категория' }
const cards = ['aroma', 'candela', 'clion', 'inmode', 'pacer'].map((slug, index) =>
  ({ id: slug, slug, title: 'Карточка ' + (index + 1), image, description: 'Описание карточки для проверки.' }))
const works = (count, revision) => cards.slice(0, count).map(card => ({
  ...card, title: card.title + ' v' + revision, serviceIds: [], categoryId: category.id, category: category.title, before: image, after: image,
}))
const feeds = {
  catalogue: { redirects: [], services: cards.map((c, homePosition) => ({ ...c, homePosition, cardTitle: c.title, cardImage: image, summary: c.description })) },
  branches: { items: [{ id: 'clinic', slug: 'clinic', address: 'Клиника', hours: null, directions: [], phone: '123',
    mapUrl: 'https://example.org/', interiorPhotos: cards.map(() => ({ url: image })) }] },
  promotions: { items: cards.map(c => ({ ...c, cardTitle: null, amount: null, oldAmount: null,
    startsOn: '2025-01-01', expires: null, heroImage: image, combined: false, hasServiceLinks: false, serviceIds: [] })) },
  articles: { items: cards.map(c => ({ ...c, published: '2025-01-01', cover: image, pinned: false, video: null, preview: null })),
    total: cards.length, pinned: null },
  equipment: { items: cards.map(c => ({ ...c, tags: [], effect: '', services: [] })) },
  products: { items: cards.map(c => ({ ...c, amount: null, url: null })) },
}

async function setup(page, worksFeed) {
  page.setDefaultTimeout(8000)
  await page.route('**/*', route => {
    const { origin, pathname } = new URL(route.request().url())
    if (origin !== base.origin || route.request().method() !== 'GET') return route.abort()
    if (pathname === image) return route.fulfill({ contentType: 'image/svg+xml',
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="300" height="300"><rect width="300" height="300" fill="green"/></svg>' })
    if (!pathname.startsWith('/api/v1/')) return route.continue()
    const name = pathname.slice('/api/v1/'.length)
    return route.fulfill({ json: name === 'works' ? worksFeed : feeds[name] ?? { items: [] } })
  })
}

async function checkDialog(page) {
  await page.goto(new URL('/works', base).href)
  const open = page.getByRole('button', { name: /Подробнее о работе/ })
  await open.press('Enter')
  const dialog = page.getByRole('dialog')
  await dialog.waitFor()
  const unchanged = async () => {
    assert(await dialog.isVisible(), 'A gesture in the dialog closed the work description')
    assert.match(await dialog.textContent(), /Карточка 1/)
    assert.equal(await page.locator('.pagination [aria-current]').textContent(), '01')
  }
  await page.keyboard.press('ArrowRight')
  const box = await dialog.boundingBox()
  const y = box.y + 35
  const from = box.x + box.width - 12
  const to = box.x + 12
  await page.mouse.move(from, y)
  await page.mouse.down()
  await page.mouse.move(to, y, { steps: 6 })
  await page.mouse.up()
  await unchanged()
  const session = await page.context().newCDPSession(page)
  await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: from, y }] })
  await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: to, y }] })
  await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await session.detach()
  await unchanged()
  await page.keyboard.press('Escape')
  await dialog.waitFor({ state: 'hidden' })
  await open.press('Enter')
  await dialog.hover()
  await page.mouse.wheel(250, 0)
  await page.waitForTimeout(500) // wheel idle + snap
  await unchanged()
  await dialog.getByRole('button').click()
  await dialog.waitFor({ state: 'hidden' })
  await open.hover({ position: { x: 60, y: 80 } })
  await page.mouse.wheel(250, 0)
  await page.locator('.pagination [aria-current]').filter({ hasText: '02' }).waitFor()
}

async function pauseAnimation(page) {
  const start = new Date('2026-01-02T00:00:00Z')
  await page.clock.install({ time: start })
  await page.clock.pauseAt(new Date(+start + 1000))
}

async function checkDialogDuringStep(page) {
  await page.goto(new URL('/works', base).href)
  const next = page.getByRole('button', { name: 'Следующая страница' })
  await next.waitFor()
  await page.locator('.mobile-carousel').evaluate(el => el.scrollIntoView({ block: 'center' }))
  await pauseAnimation(page)
  await next.press('Enter')
  await page.clock.runFor(32)
  const open = page.getByRole('button', { name: /Подробнее о работе/ })
  const box = await open.boundingBox()
  assert(box.x < 0, 'The first card should already be moving')
  await page.mouse.click(box.x + box.width - 50, box.y + 75)
  const dialog = page.getByRole('dialog', { name: /Карточка 1/ })
  await dialog.waitFor()
  await page.clock.runFor(500)
  assert.equal(await page.locator('.pagination [aria-current]').textContent(), '02')
  assert(await dialog.isVisible(), 'The previous transition must not dismiss the selected work')
  await page.keyboard.press('Escape')
  await dialog.waitFor({ state: 'hidden' })
  await page.locator('.works-comparison button:focus').waitFor()
  assert(await open.evaluate(button => button === document.activeElement), 'Return focus to the current work')
}

async function checkRefresh(page, worksFeed) {
  await page.goto(new URL('/works', base).href)
  const active = page.locator('.mobile-carousel > div:not([inert])')
  const next = page.getByRole('button', { name: 'Следующая страница' })
  await next.waitFor()
  await pauseAnimation(page)
  for (const [revision, [count, expected]] of [[5, 2], [4, 3], [4, 4], [1, 1]].entries()) {
    await next.evaluate(button => button.click())
    await page.clock.runFor(48)
    const offset = () => active.evaluate(el => el.getBoundingClientRect().left - el.parentElement.getBoundingClientRect().left)
    assert(Math.abs(await offset()) > 1, 'Expected a partially animated step before the update')
    worksFeed.items = works(count, revision + 1)
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
    await active.locator(`button[aria-label$="v${revision + 1}"]`).waitFor({ state: 'attached' })
    await page.clock.runFor(450)
    assert(Math.abs(await offset()) < .5, 'The track must settle on a whole slide after a refresh')
    assert.match(await active.locator('button[aria-haspopup]').getAttribute('aria-label'), new RegExp('Карточка ' + expected + ' '))
  }
}

// Send both presses in one frame, before the first transition can cross its midpoint.
async function twice(page, label) {
  await page.getByRole('button', { name: label, exact: true }).evaluate(button => { button.click(); button.click() })
}

async function checkRapid(page) {
  await page.goto(new URL('/contacts', base).href)
  await page.locator('.room-carousel').focus()
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('ArrowRight')
  await page.locator('.room-carousel [aria-live]').filter({ hasText: 'Фото 3 из 5' }).waitFor()
  await twice(page, 'Предыдущее фото')
  await page.locator('.room-carousel [aria-live]').filter({ hasText: 'Фото 1 из 5' }).waitFor()

  await page.goto(base.href)
  await twice(page, 'Следующие работы')
  await page.locator('.works-carousel-frame [aria-live]').filter({ hasText: 'Страница 3 из 4' }).waitFor()
  await twice(page, 'Следующая статья')
  await page.locator('.article-card[data-active=true] h3').filter({ hasText: 'Карточка 3' }).waitFor()
  const expand = async () => {
    await page.locator('.services-scroll').evaluate(section => window.scrollBy(0, section.getBoundingClientRect().bottom - 250))
    await page.locator('.services-deck[data-expanded=true]').waitFor()
  }
  await expand()
  await twice(page, 'Следующая услуга')
  const selected = page.locator('.service-card[data-active=true] strong')
  await selected.filter({ hasText: 'Карточка 3' }).waitFor()
  await page.evaluate(() => window.scrollTo(0, 0))
  await page.locator('.services-deck[data-expanded=false]').waitFor()
  await expand()
  assert.equal(await selected.textContent(), 'Карточка 3')
  for (const index of [4, 5, 1]) {
    await page.locator('.services-deck').press('ArrowRight')
    await selected.filter({ hasText: 'Карточка ' + index }).waitFor()
  }

  await page.setViewportSize(mobile)
  await twice(page, 'Следующая акция')
  await page.locator('.promo-card[data-settled][data-index="2"]').waitFor()
  await page.goto(new URL('/about', base).href)
  await twice(page, 'Следующий слайд: Оборудование клиники')
  await page.locator('.about-mobile-equipment [role=status]').filter({ hasText: 'Слайд 3 из 5' }).waitFor()
  await twice(page, 'Следующий товар')
  await page.locator('.about-products [role=status]').filter({ hasText: 'Карточка 3' }).waitFor()

  await page.goto(new URL('/reviews', base).href)
  await page.locator('.review-platform-stage').hover()
  await page.mouse.wheel(165, 0)
  await page.waitForFunction(() => document.querySelector('.review-platform-stage').style.getPropertyValue('--platform-drag') === '1')
}

const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
try {
  for (const check of [checkDialog, checkDialogDuringStep, checkRefresh, checkRapid]) {
    const page = await browser.newPage({ viewport: check === checkRapid ? desktop : mobile, hasTouch: true })
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    const worksFeed = { items: works(4, 0) }
    try {
      await setup(page, worksFeed)
      await check(page, worksFeed)
      assert.deepEqual(errors, [])
      console.log(check.name, 'passed')
    } catch (error) {
      console.error(check.name, error, errors)
      process.exitCode = 1
    } finally {
      await page.close()
    }
  }
} finally {
  await browser.close()
}
