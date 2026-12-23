import assert from 'node:assert/strict'
import { join } from 'node:path'
import { chromium } from 'playwright'

const base = process.env.TEST_URL || 'http://127.0.0.1:5173'
const output = process.env.SCREENSHOTS_DIR
const browser = await chromium.launch()
const cards = (await (await fetch(base + '/api/v1/loyalty')).json()).program.cards
const products = (await (await fetch(base + '/api/v1/products')).json()).items

async function shot(locator, name) {
  if (output) await locator.screenshot({ path: join(output, name + '.png') })
}

async function swipe(page, target, dx, dy = 0) {
  const session = await page.context().newCDPSession(page)
  const box = await target.boundingBox()
  const point = t => ({ x: box.x + box.width / 2 + dx * (t - .5), y: box.y + box.height / 2 + dy * (t - .5) })
  await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point(0)] })
  for (let i = 1; i <= 8; i++) await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [point(i / 8)] })
  await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await session.detach()
}

async function checkCards(page, width) {
  await page.goto(base + '/loyalty')
  const payment = page.locator('.registration-card .registration-payment')
  await payment.waitFor()
  assert.equal(await payment.textContent(), 'оплата ТОЛЬКО НАЛИЧНЫМИ')
  const warning = await payment.boundingBox()
  const registration = await page.locator('.registration-card .interior-button').boundingBox()
  assert(warning.y + warning.height < registration.y)
  const box = page.locator('.bonus-badge')
  await box.evaluate(el => el.scrollIntoView({ block: 'center' }))
  await page.evaluate(() => document.fonts.ready)
  await page.waitForTimeout(400)
  await shot(box, 'front' + width)
  for (const index of [1, 2, 0]) {
    const selected = page.locator('.bonus-card').nth(index)
    const card = cards[index]
    const tap = () => width >= 960 ? selected.click() : selected.tap()
    await tap()
    await page.waitForTimeout(180)
    assert.equal(await selected.getAttribute('aria-expanded'), 'true')
    assert.equal(await selected.locator('.bonus-cashback').textContent(), 'Кэшбэк ' + card.cashback)
    assert.equal(await selected.locator('.bonus-terms span:last-child').textContent(), card.condition)
    const rect = await selected.boundingBox()
    assert(rect.x >= 0 && rect.x + rect.width <= width)
    await shot(box, 'card' + width + '-' + index)
    await tap()
    await page.waitForTimeout(150)
    if (width >= 960) await page.getByRole('button', { name: 'Следующая карта' }).click()
    else await swipe(page, box, -Math.min(280, width * .75))
    await page.waitForTimeout(250)
  }
  const separators = await page.locator('.price-table li').evaluateAll(rows => rows.map(el => getComputedStyle(el).borderBottomWidth))
  assert(separators.length && separators.every(value => value === '0px'))
}

async function checkShopLinks(page, width) {
  const desktop = width >= 960
  const displayed = products.slice(0, 4)
  let items = displayed.map(item => ({ ...item, url: null, amount: null }))
  const endpoint = base + '/api/v1/products'
  await page.route(endpoint, route => route.fulfill({ json: { items } }))
  // Keep the page in place and verify the actual destination without going online.
  await page.route('https://example.invalid/**', route => route.fulfill({ status: 204 }))
  await page.goto(base + '/about')
  const controls = page.locator(desktop ? '.about-care-arrow button' : '.about-shop')
  await controls.first().waitFor()
  assert.equal(await controls.count(), desktop ? items.length : 1)
  const next = page.getByRole('button', { name: 'Следующий товар' })
  for (const [i, item] of items.entries()) {
    const control = controls.nth(desktop ? i : 0)
    if (desktop) assert.ok((await control.getAttribute('aria-label')).includes(item.title))
    else assert.equal(await page.locator('.about-product[aria-hidden=false] img').getAttribute('alt'), item.title)
    assert(await control.isDisabled())
    await control.click({ force: true })
    assert.equal(await page.locator('dialog[open]').count(), 0)
    if (!desktop && items.length > 1) await next.click()
  }
  items = items.map((item, index) => ({ ...item, url: 'https://example.invalid/' + index }))
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
  for (const [i, item] of items.entries()) {
    const control = controls.nth(desktop ? i : 0)
    const request = page.waitForRequest(item.url)
    await control.click()
    await request
    if (!desktop && items.length > 1) await next.click()
  }
  assert.equal(await page.locator('.about-care-price, .about-price').count(), 0)
  assert.equal(await page.locator('dialog[open]').count(), 0)
}

async function checkCare(page, width) {
  await page.goto(base + '/about')
  const track = page.locator('.section-marquee-track').first()
  await page.locator('.section-marquee').first().hover()
  const [running, duration, easing, seam, half] = await track.evaluate(el => {
    const animation = el.getAnimations()[0]
    const style = getComputedStyle(el)
    const state = style.animationPlayState
    animation.pause()
    function x(time) {
      animation.currentTime = time
      return el.getBoundingClientRect().left
    }
    const start = x(0)
    const span = el.children[0].getBoundingClientRect().width
    return [state, style.animationDuration, style.animationTimingFunction, x(32000) - start, x(16000) - start + span / 2]
  })
  assert.deepEqual([running, duration, easing], ['running', '32s', 'linear'])
  assert(Math.abs(seam) < .1 && Math.abs(half) < .1)
  if (width >= 960 || products.length < 2) return
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  const region = page.locator('.about-products')
  await region.evaluate(el => el.scrollIntoView({ block: 'center' }))
  await page.waitForTimeout(380)
  const next = page.getByRole('button', { name: 'Следующий товар', exact: true })
  const front = region.locator('[aria-hidden=false] img')
  const verify = async i => assert.equal(await front.getAttribute('alt'), products[i % products.length].title)
  await verify(0)
  const moving = region.locator('[data-slot="1"] img')
  const before = await moving.boundingBox()
  await shot(region, 'start' + width)
  await next.click()
  await page.waitForTimeout(130)
  const middle = await moving.boundingBox()
  await shot(region, 'middle' + width)
  await page.waitForTimeout(680)
  const after = await moving.boundingBox()
  await shot(region, 'finish' + width)
  assert(before.x > middle.x && middle.x > after.x && before.width < middle.width && middle.width < after.width)
  await verify(1)
  // On tablets the deck stops growing, so use one product step, not a viewport fraction.
  const step = (await region.boundingBox()).width * .46
  await swipe(page, region, step)
  await page.waitForTimeout(790)
  await verify(0)
  for (let i = 0; i < 3; i++) await swipe(page, region, -step)
  await page.waitForTimeout(820)
  await verify(3)
  await region.tap()
  assert.equal(await page.locator('dialog[open]').count(), 0)
  const y = await page.evaluate(() => scrollY)
  await swipe(page, region, 0, -120)
  await page.waitForTimeout(350)
  assert(await page.evaluate(() => scrollY) > y)
}

try {
  for (const width of [390, 320, 768, 1280, 1920]) {
    const page = await browser.newPage({ viewport: { width, height: width >= 960 ? 1080 : 844 }, reducedMotion: 'reduce', hasTouch: true })
    page.setDefaultTimeout(8000)
    await page.route('**/*', route => new URL(route.request().url()).origin === base && route.request().method() === 'GET' ? route.continue() : route.abort())
    await checkCards(page, width)
    await checkCare(page, width)
    await page.emulateMedia({ reducedMotion: 'reduce' })
    if (products.length) await checkShopLinks(page, width)
    console.log('Loyalty, marquee and products OK', width)
    await page.close()
  }
} finally { await browser.close() }
