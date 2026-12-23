import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { chromium } from 'playwright'

// Exercise the local app with its published feed. Keep the synthetic clip in memory only.
const base = new URL(process.env.ARTICLE_TEST_URL ?? 'http://127.0.0.1:5173/')
const clip = execFileSync('ffmpeg', [
  '-loglevel', 'error', '-f', 'lavfi', '-i', 'color=blue:s=160x90:d=3',
  '-c:v', 'libvpx', '-f', 'webm', 'pipe:1',
])

async function swipe(page, mobile) {
  const box = await page.locator('.article-deck').boundingBox()
  const x = box.x + box.width * (mobile ? .85 : .58)
  const y = box.y + box.height * .4
  if (mobile) {
    const session = await page.context().newCDPSession(page)
    const touch = (type, x) => session.send('Input.dispatchTouchEvent', {
      type, touchPoints: x == null ? [] : [{ x, y }],
    })
    await touch('touchStart', x)
    for (let i = 1; i <= 8; i++) await touch('touchMove', x - box.width * i * .09)
    await touch('touchEnd')
    await session.detach()
  } else {
    await page.mouse.move(x, y)
    await page.mouse.down()
    await page.mouse.move(x - box.width * .2, y, { steps: 8 })
    await page.mouse.up()
  }
}

async function checkUnavailableVideo(page, url) {
  const disabled = page.getByRole('button', { name: 'Видео публикации пока недоступно' })
  await disabled.scrollIntoViewIfNeeded()
  assert(await disabled.isDisabled())
  await page.locator('.article-pinned-video-still').evaluate(img => img.decode())
  const box = await disabled.boundingBox()
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
  assert.equal(page.url(), url)
  assert.equal(await page.locator('.article-player').count(), 0)
}

async function checkAvailableVideo(page, url, keyboard = false) {
  const play = page.getByRole('button', { name: 'Смотреть видео публикации' })
  if (keyboard) await play.press('Enter')
  else await play.click()
  await page.waitForFunction(() => document.querySelector('.article-player')?.currentTime > 0)
  const player = page.locator('.article-player')
  assert(await player.evaluate(video => video === document.activeElement))
  if (keyboard) {
    await page.keyboard.press('Space')
    await page.waitForFunction(() => document.querySelector('.article-player')?.paused)
    await page.keyboard.press('Space')
    await play.waitFor()
    assert(await play.evaluate(button => button === document.activeElement))
    await play.click()
    await player.waitFor()
  }
  assert.equal(page.url(), url)
}

async function check(browser, width, height) {
  const mobile = width < 960
  const page = await browser.newPage({ viewport: { width, height }, hasTouch: mobile })
  page.setDefaultTimeout(8000)
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  await page.route('**/*', route => {
    const req = route.request()
    return req.method() === 'GET' && new URL(req.url()).origin === base.origin ? route.continue() : route.abort()
  })
  await page.route('**/preview.webm', route => route.fulfill({ contentType: 'video/webm', body: clip }))
  let hasVideo = false
  await page.route('**/api/v1/articles*', async route => {
    const response = await route.fetch()
    const feed = await response.json()
    const list = route.request().url().includes('?')
    assert(feed.pinned && (list || feed.items.length > 1), 'Expected a pinned article and a carousel')
    feed.pinned.video = hasVideo ? '/preview.webm' : null
    await route.fulfill({ response, json: feed })
  })

  await page.goto(base.href)
  await checkUnavailableVideo(page, base.href)
  hasVideo = true
  await page.reload()
  const title = page.locator('.article-pinned-link span')
  await title.hover()
  await page.waitForFunction(() => {
    const style = getComputedStyle(document.querySelector('.article-pinned-link span'))
    return style.textDecorationLine === 'underline' && style.textDecorationColor === style.color
  })
  await checkAvailableVideo(page, base.href)

  const deck = page.locator('.article-deck')
  await deck.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
  const link = deck.getByRole('link')
  const first = await link.getAttribute('href')
  assert.equal(await deck.locator('[data-active=false] a').count(), 0)
  if (!mobile) {
    const box = await deck.boundingBox()
    for (const fraction of [.17, .83]) {
      await page.mouse.click(box.x + box.width * fraction, box.y + box.height * .4)
      assert.equal(page.url(), base.href)
      assert.equal(await link.getAttribute('href'), first)
    }
  }

  await swipe(page, mobile)
  await page.waitForFunction(first => document.querySelector('.article-deck a')?.getAttribute('href') !== first, first)
  assert.equal(page.url(), base.href)
  await link.press('ArrowLeft')
  await deck.locator('a[href="' + first + '"]:focus').waitFor()
  await page.getByRole('button', { name: 'Следующая статья', exact: true }).click()
  await page.waitForFunction(first => document.querySelector('.article-deck a')?.getAttribute('href') !== first, first)
  const target = await link.getAttribute('href')
  await link.click()
  await page.waitForURL(new URL(target, base).href)
  await page.locator('.publication-cover').waitFor()
  assert.equal(await page.locator('section.publication-row a[href^="/articles/"]').count(), 0)
  await page.reload()
  await page.locator('.publication-cover').waitFor()
  await page.goBack()
  await deck.waitFor()

  const list = new URL('/articles', base)
  await page.goto(list.href)
  await checkAvailableVideo(page, list.href, true)
  hasVideo = false
  // Updating the feed can remove the clip without unmounting the pinned article.
  if (mobile) await page.getByRole('button', { name: 'Сначала старые' }).click()
  else await page.locator('.article-sort select').selectOption('oldest')
  await checkUnavailableVideo(page, list.href)
  await title.click()
  await page.locator('.publication-cover').waitFor()
  assert.deepEqual(errors, [])
  await page.close()
  console.log('Article video, title, carousel, swipe, detail and history passed at', width)
}

const browser = await chromium.launch()
try {
  await check(browser, 1920, 1080)
  await check(browser, 768, 1024)
  await check(browser, 390, 844)
} finally {
  await browser.close()
}
