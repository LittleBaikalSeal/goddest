// Run against the local public site. Use real transitions, including rapid reversals.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'

const base = new URL(process.env.TEST_URL || 'http://127.0.0.1:5173').origin
assert.match(base, /^http:\/\/127\.0\.0\.1:\d+$/)
const browser = await chromium.launch()

async function check(width) {
  const mobile = width < 960
  const page = await browser.newPage({
    viewport: { width, height: 720 }, hasTouch: mobile, isMobile: mobile, reducedMotion: 'no-preference',
  })
  page.setDefaultTimeout(7500)
  await page.route('**/*', route => route.request().url().startsWith(base + '/') && route.request().method() === 'GET'
    ? route.continue() : route.abort())
  const header = page.locator('.hero-header')
  async function scroll(top, state) {
    const result = await header.evaluate(async (element, top) => {
      window.scrollTo({ top, behavior: 'instant' })
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(resolve))))
      return [window.scrollY, element.dataset.scroll, getComputedStyle(element).transitionDuration]
    }, top)
    assert.deepEqual(result, [top, state, state === 'hidden' ? '0.42s, 0.36s' : '0.56s, 0.38s, 0.32s, 0.32s'])
  }

  for (const path of ['/', '/services', '/prices']) {
    await page.goto(base + path, { waitUntil: 'domcontentloaded' })
    await header.waitFor()
    await page.evaluate(() => document.fonts.ready)
    await page.waitForFunction(() => document.documentElement.scrollHeight > innerHeight + 1100)
    const start = await header.boundingBox()
    await scroll(23, 'top')
    if (mobile && path === '/prices') {
      await page.setViewportSize({ width: width + 1, height: 720 })
      await scroll(23, 'top')
      await page.setViewportSize({ width, height: 720 })
      await scroll(23, 'top')
    }
    await scroll(24, 'hidden')
    await scroll(1050, 'hidden')
    await scroll(1039, 'hidden')
    await scroll(1038, 'visible')
    await scroll(1040, 'visible')
    await scroll(1062, 'hidden')
    await page.waitForFunction(() => document.querySelector('.hero-header').getBoundingClientRect().bottom <= 0)
    await scroll(990, 'visible')
    await page.waitForFunction(() => getComputedStyle(document.querySelector('.hero-header')).transform === 'none')
    assert.deepEqual(await header.boundingBox(), start)

    if (mobile) {
      await page.locator('.hero-menu-toggle').tap()
      await page.locator('.header-mobile[open]').waitFor()
      assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).overflow), 'hidden')
      await page.setViewportSize({ width, height: 640 })
      await page.getByLabel('Закрыть меню').tap()
      await page.setViewportSize({ width, height: 720 })
      assert.equal(await page.evaluate(() => scrollY), 990)
      assert.equal(await header.getAttribute('data-scroll'), 'visible')
    }
    if (width === 768 && path === '/') {
      // Changing layout must not reset the direction as if we had just scrolled down.
      await scroll(360, 'visible')
      await page.setViewportSize({ width: 1024, height: 720 })
      await page.locator('.hero-ticker').waitFor({ state: 'detached' })
      assert.equal(await header.getAttribute('data-scroll'), 'visible')
      await page.setViewportSize({ width, height: 720 })
      await page.locator('.hero-ticker').waitFor()
      assert.equal(await header.getAttribute('data-scroll'), 'visible')
    }
    await scroll(12, 'top')
    await scroll(0, 'top')
    assert.deepEqual(await header.boundingBox(), start)
  }
  await page.close()
  console.log('Header scroll OK', width)
}

try {
  for (const width of [320, 390, 768, 1440]) await check(width)
} finally {
  await browser.close()
}
