import assert from 'node:assert/strict'
import { once } from 'node:events'
import { mkdtemp, rm } from 'node:fs/promises'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'
import sharp from 'sharp'

const project = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const storage = await mkdtemp(join(tmpdir(), 'goddess-ui-'))
assert.equal(process.env.TEST_ISOLATED, 'yes', 'Use an isolated catalogue with two articles, published services, no reviews and a dedicated MinIO bucket')
const { Client } = await import('minio')
const { databaseConfig, storageConfig } = await import('../src/config.js')
const { createPool } = await import('../src/db/pool.js')
const { processVideo } = await import('../src/features/media/video.js')
const { bucket, ...options } = storageConfig(process.env)
const pool = createPool(databaseConfig(process.env))
const media = { pool, bucket, storage: new Client(options), tmpDir: storage }
const { createApp } = await import('../src/app.js')
// Use the installed Vite runtime without adding a backend dependency.
const { createServer } = await import('../../frontend/node_modules/vite/dist/node/index.js')
const api = createApp({ mode: 'development' }, undefined, undefined, media).listen(0, '127.0.0.1')
await once(api, 'listening')
const backend = `http://127.0.0.1:${(api.address() as AddressInfo).port}`
const vite = await createServer({ root: join(project, 'frontend'), configFile: join(project, 'frontend/vite.config.ts'), server: { host: '127.0.0.1', port: 0, fs: { allow: [project] },
  proxy: Object.fromEntries(['/api/admin', '/api/v1', '/api/booking'].map(path => [path, { target: backend }])) } })
let browser: Awaited<ReturnType<typeof chromium.launch>> | undefined
try {
  await vite.listen()
  const url = `http://127.0.0.1:${(vite.httpServer!.address() as AddressInfo).port}`
  browser = await chromium.launch({ headless: true })
  const page = await browser.newPage()
  const failures: string[] = []
  page.on('pageerror', error => { failures.push(error.message); console.error('Browser error:', error.message) })
  await page.goto(url)
  await page.locator('#services-heading').waitFor({ state: 'attached' })
  const article = page.locator('.article-pinned')
  for (const [width, height] of [[1920,1080], [1440,900], [1366,768], [1024,768], [768,1024], [390,844], [844,390], [320,568]]) {
    await page.setViewportSize({ width, height })
    await article.scrollIntoViewIfNeeded()
    await page.waitForTimeout(80)
    await page.evaluate(() => document.fonts.ready)
    const box = await article.boundingBox()
    const copy = await article.locator('.article-pinned-layout').boundingBox()
    const art = await article.locator('.article-pinned-art').boundingBox()
    assert(box && copy && art)
    const desktop = width >= 960
    const unit = width / 1920
    const mobileWidth = Math.min(width - 48, 520)
    // Figma 4993:45772 / 4993:45229. Long live copy can add lines to the banner.
    const portraitSize = Math.min(mobileWidth - 2, 420)
    const bannerHeight = desktop ? Math.max(800 * unit, copy.height + 128 * unit) : copy.height + 12 + portraitSize
    assert(Math.abs(box.width - (desktop ? 1840 * unit : mobileWidth)) < 1, 'pinned article width')
    assert(Math.abs(box.height - bannerHeight) < 1, 'pinned article content and photo fit')
    assert(Math.abs(copy.y - box.y - (desktop ? 64 * unit : 0)) < 1, 'pinned article top inset')
    assert(Math.abs(art.width - (desktop ? 1880 * unit : portraitSize)) < 1, 'pinned art reaches the right inset')
    assert(Math.abs(art.y + art.height - box.y - box.height) < 1, 'portrait anchored to the banner bottom')
    const stage = page.locator('.article-stage')
    const center = await stage.locator('[data-active=true] a').boundingBox()
    assert(center && Math.abs(center.y - box.y - box.height - (desktop ? 64 * unit : 24)) < 1, 'gap before active article')
    assert(Math.abs(center.width - (desktop ? 712 * unit : mobileWidth)) < 1, 'active article width')
    assert(Math.abs(center.height - (desktop ? 558 * unit : 480)) < 1, 'active article height')
    assert.equal(await stage.locator('a').count(), 1, 'only the active card links to an article')
    assert.equal(await stage.locator('[data-active=false] a').count(), 0, 'side cards have no links')
    if (width === 1920 || width === 390) {
      await article.evaluate(element => scrollTo(0, element.getBoundingClientRect().top + scrollY - 64))
      await page.screenshot({ path: `/tmp/goddess-articles-${width}.png` })
    }
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), `horizontal overflow ${width}x${height}`)
    if (!desktop) {
      const current = page.locator('#services .mobile-carousel > div:not([inert]) .mobile-service')
      const original = await current.getAttribute('href')
      assert(original?.startsWith('/services/'))
      assert.equal((await current.boundingBox())?.height, 480)
      await page.getByRole('button', { name: 'Следующая услуга', exact: true }).click()
      await page.waitForFunction(href => document.querySelector('#services .mobile-carousel > div:not([inert]) .mobile-service')?.getAttribute('href') !== href, original)
      assert.notEqual(await current.getAttribute('href'), original)
      await page.getByRole('button', { name: 'Предыдущая услуга', exact: true }).click()
      await page.waitForFunction(href => document.querySelector('#services .mobile-carousel > div:not([inert]) .mobile-service')?.getAttribute('href') === href, original)
      continue
    }
    // Pinning and timeline are checked with native scroll position in both directions.
    const section = page.locator('.services-scroll')
    // Check entry spacing before the scene reaches its centered sticky position.
    await section.evaluate(element => {
      const sticky = element.firstElementChild as HTMLElement
      const pinTop = parseFloat(getComputedStyle(sticky).top) || 0
      const toolsHeight = document.querySelector('#services .section-marquee')!.getBoundingClientRect().height
      const entryTop = Math.max(pinTop + 80, toolsHeight + 64 + 80)
      scrollTo(0, element.getBoundingClientRect().top + scrollY - entryTop)
    })
    await page.waitForTimeout(80)
    const entry = await section.evaluate(element => {
      const sticky = element.firstElementChild as HTMLElement
      const tools = document.querySelector('#services .section-marquee')!.getBoundingClientRect()
      const unit = parseFloat(getComputedStyle(element.querySelector('.services-deck')!).fontSize)
      return { gap: element.getBoundingClientRect().top - tools.bottom, stageHeight: sticky.getBoundingClientRect().height, unit, top: sticky.getBoundingClientRect().top, flowTop: element.getBoundingClientRect().top }
    })
    assert(Math.abs(entry.gap - Math.max(24, 64 * unit)) < .1, 'scaled gap between the heading and the service scene')
    assert(Math.abs(entry.stageHeight - 1231.926 * entry.unit) < .1, 'intrinsic Figma scene height is independent of viewport height')
    assert(Math.abs(entry.top - entry.flowTop) < 1, 'scene keeps its design spacing before pinning')
    if (width === 1920) await page.screenshot({ path: '/tmp/goddess-services-entry-spacing.png' })
    const bounds = await section.evaluate(element => {
      const sticky = element.firstElementChild as HTMLElement
      const pinTop = parseFloat(getComputedStyle(sticky).top) || 0
      return { start: element.getBoundingClientRect().top + scrollY - pinTop, distance: element.clientHeight - sticky.offsetHeight, pinTop }
    })
    const poses: Record<string, string>[] = []
    for (const progress of [0, .25, .6, .8, 1, .8, .6, .25, 0]) {
      await page.evaluate(y => window.scrollTo(0, y), bounds.start + bounds.distance * progress)
      await page.waitForTimeout(650)
      const pose = await page.locator('.services-deck').evaluate(element => ({ fold: (element as HTMLElement).style.getPropertyValue('--fold'), rocking: (element as HTMLElement).style.getPropertyValue('--rocking-time'), transform: getComputedStyle(element.querySelector('.services-ring')!).transform }))
      const faceSize = await page.locator('.service-card[data-active=true]').evaluate(element => ({ width: parseFloat(getComputedStyle(element).width), height: parseFloat(getComputedStyle(element).height) }))
      const cardScale = width < 768 ? Math.min(width * .0015, height * .0009) : Math.min(width / 1920, 1)
      assert(Math.abs(faceSize.width - 532 * cardScale) < .1 && Math.abs(faceSize.height - 683 * cardScale) < .1, `Figma face size throughout folding at ${width}x${height}, progress ${progress}: ${JSON.stringify(faceSize)}`)
      poses.push(pose)
      const pin = await page.locator('.services-sticky').boundingBox()
      assert(pin && Math.abs(pin.y - bounds.pinTop) < 2 && Math.abs(pin.height - entry.stageHeight) < 1, `centered sticky pin at ${width}x${height}, ${progress}`)
      const deckBox = await page.locator('.services-deck').boundingBox()
      assert(deckBox && Math.abs(deckBox.y + deckBox.height / 2 - height / 2) < 1, 'carousel stage stays at the center of the viewport')
      if (progress === 0) {
        const ringBounds = await page.locator('.service-card[data-copy=false]').evaluateAll(cards => {
          const boxes = cards.map(card => card.getBoundingClientRect())
          return { top: Math.min(...boxes.map(box => box.top)), bottom: Math.max(...boxes.map(box => box.bottom)) }
        })
        assert(Math.abs((ringBounds.top + ringBounds.bottom) / 2 - height / 2) < 3, 'folded ring is visually centered in the viewport')
      }
    }
    assert.equal(Number(poses[0].fold), 1)
    assert.equal(Number(poses[4].fold), 0)
    for (let index = 0; index < 4; index++) assert.deepEqual(poses[index], poses[8 - index], 'reverse scroll must restore the same pose')
    if (width === 1920) await page.screenshot({ path: '/tmp/goddess-services-folded.png' })
    await page.evaluate(y => window.scrollTo(0, y), bounds.start + bounds.distance)
    await page.waitForTimeout(650)
    const card = await page.locator('.service-card[data-active=true]').boundingBox()
    const designScale = width < 768 ? Math.min(width * .0015, height * .0009) : Math.min(width / 1920, 1)
    assert(card && Math.abs(card.width - 532 * designScale) < 1 && Math.abs(card.height - 683 * designScale) < 1, `unfolded card keeps Figma dimensions at ${width}x${height}: ${JSON.stringify(card)}`)
    if (width === 1920) await page.screenshot({ path: '/tmp/goddess-services-open.png' })
    assert(Math.abs(card.y + card.height / 2 - height / 2) < 1, 'unfolded cards are centered vertically')
    const action = await page.locator('.services-actions').boundingBox()
    assert(action && action.y >= card.y + card.height + 23, 'booking actions follow the expanded row without covering cards')
    const stopped = await page.locator('.services-deck').getAttribute('style')
    await page.waitForTimeout(250)
    assert.equal(await page.locator('.services-deck').getAttribute('style'), stopped)
    console.log(`Viewport ${width}x${height}: preview fit, no horizontal overflow, reversible pin/scrub.`)
  }
  await page.setViewportSize({ width: 1440, height: 900 })
  const start = await page.locator('.services-scroll').evaluate(element => element.getBoundingClientRect().top + scrollY)
  await page.evaluate(y => scrollTo(0, y + 1000), start)
  await page.waitForTimeout(100)
  const beforeInput = await page.locator('.services-deck').evaluate(element => Number((element as HTMLElement).style.getPropertyValue('--fold')))
  await page.keyboard.press('PageDown')
  await page.waitForTimeout(500)
  const afterKey = await page.locator('.services-deck').evaluate(element => Number((element as HTMLElement).style.getPropertyValue('--fold')))
  assert(afterKey < beforeInput, 'keyboard PageDown advances the scroll timeline')
  await page.mouse.wheel(0, -600)
  await page.waitForTimeout(500)
  const afterWheel = await page.locator('.services-deck').evaluate(element => Number((element as HTMLElement).style.getPropertyValue('--fold')))
  assert(afterWheel > afterKey, 'vertical wheel reverses the timeline')
  await page.emulateMedia({ reducedMotion: 'reduce' })
  assert.equal(await page.locator('.services-sticky').evaluate(element => getComputedStyle(element).position), 'relative')
  await page.waitForFunction(() => document.querySelector<HTMLElement>('.services-deck')?.style.getPropertyValue('--fold') === '0')
  assert.equal(await page.locator('.services-deck').evaluate(element => Number((element as HTMLElement).style.getPropertyValue('--fold'))), 0)
  await page.locator('#services .section-marquee').hover()
  const track = page.locator('#services .section-marquee-track')
  const startX = await track.evaluate(el => el.getBoundingClientRect().x)
  await page.waitForTimeout(150)
  assert(await track.evaluate(el => el.getBoundingClientRect().x) !== startX, 'headings move on hover even under reduced motion')
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.setViewportSize({ width: 390, height: 844 })
  // Public empty/loading states come from the actual isolated API.
  await page.getByText('Опубликованных отзывов пока нет.', { exact: true }).waitFor({ state: 'attached' })
  await page.goto(url + '/admin/')
  await page.getByRole('button', { name: 'Отзывы Оценки, тексты, фото и видео', exact: true }).click()
  await page.getByRole('button', { name: 'Добавить отзыв', exact: true }).click()
  await page.getByRole('combobox', { name: 'Источник отзыва', exact: true }).selectOption('yandex')
  assert.equal(await page.getByRole('spinbutton').count(), 0, 'rating uses only stars')
  await page.getByRole('button', { name: '4 с половиной из 5 звёзд', exact: true }).click()
  await page.getByRole('textbox', { name: /Текст отзыва/ }).fill('Браузерная проверка\nСпасибо врачу!')
  const photo = await sharp({ create: { width: 60, height: 100, channels: 3, background: '#8c9a8c' } }).jpeg().toBuffer()
  await page.locator('input[multiple]').setInputFiles([{ name: 'review.jpg', mimeType: 'image/jpeg', buffer: photo }, { name: 'second.jpg', mimeType: 'image/jpeg', buffer: photo }])
  await page.getByRole('dialog').getByRole('button', { name: 'Далее', exact: true }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Применить', exact: true }).click()
  await page.getByRole('button', { name: 'Удалить фото 2', exact: true }).waitFor()
  await page.getByLabel('Фото 2 выше', { exact: true }).click()
  await page.getByRole('button', { name: 'Загрузить с устройства', exact: true }).click()
  const upload = page.waitForResponse(r => r.url().includes('?purpose=review-video'))
  await page.locator('input[accept^="video/"]').setInputFiles(join(project, 'backend/test/fixtures/review.mp4'))
  assert.equal((await upload).status(), 202)
  await processVideo(media, new AbortController().signal)
  await page.getByRole('button', { name: 'Использовать видео', exact: true }).click()
  await page.getByRole('button', { name: 'Убрать видео', exact: true }).waitFor()
  await page.getByRole('button', { name: 'Предпросмотр и публикация', exact: true }).click()
  const previewCard = page.locator('dialog[open] .review-card')
  assert.equal(await previewCard.locator('.review-photos img').count(), 2)
  await previewCard.getByRole('button', { name: 'Воспроизвести видеоотзыв' }).click()
  await page.locator('dialog.video-dialog video[controls]').waitFor()
  await page.getByRole('button', {name:'Закрыть видео'}).click()
  await page.getByRole('button', { name: 'Подтвердить публикацию', exact: true }).click()
  await page.getByRole('button', { name: 'Редактировать', exact: true }).waitFor()
  const publicRows = (await (await fetch(backend + '/api/v1/reviews')).json()).items
  assert.equal(publicRows.length, 1)
  assert.equal(publicRows[0].photos.length, 2)
  assert(publicRows[0].video)
  assert.equal(publicRows[0].source, 'yandex')
  assert.equal(publicRows[0].rating, 4.5)
  await page.goto(url)
  await page.setViewportSize({ width: 1920, height: 1080 })
  await page.locator('.reviews-stage').scrollIntoViewIfNeeded()
  const movingColumn = page.locator('.reviews-column[data-column="2"]')
  const movingTrack = movingColumn.locator('.review-track')
  await page.waitForFunction(() => document.querySelector('.reviews-stage')?.getAttribute('data-paused') === 'false')
  const hoverTarget = await movingColumn.locator('.review-slot').evaluateAll(slots => {
    const index = slots.findIndex(slot => { const box = slot.getBoundingClientRect(); return box.top > 160 && box.bottom < innerHeight - 160 })
    const box = slots[index].getBoundingClientRect()
    return { index, x: box.x + box.width / 2, y: box.y + 32 }
  })
  await page.mouse.move(hoverTarget.x, hoverTarget.y)
  await page.waitForTimeout(100)
  assert.equal(await movingTrack.evaluate(element => getComputedStyle(element).animationPlayState), 'paused', 'hover immediately pauses the hovered column')
  assert.equal(await page.locator('.reviews-column[data-column="1"] .review-track').evaluate(element => getComputedStyle(element).animationPlayState), 'running', 'other columns keep moving')
  const stoppedTransform = await movingTrack.evaluate(element => getComputedStyle(element).transform)
  await page.waitForTimeout(200)
  assert.equal(await movingTrack.evaluate(element => getComputedStyle(element).transform), stoppedTransform, 'hovered card stays still')
  const photoButton = movingColumn.locator('.review-slot').nth(hoverTarget.index).getByRole('button', { name: 'Открыть фото отзыва 1', includeHidden: true })
  const pageCount = page.context().pages().length
  await photoButton.click()
  const photoPopup = page.getByRole('dialog', { name: 'Фото отзыва', exact: true })
  await photoPopup.waitFor()
  await photoPopup.locator('img').evaluate(image => image.decode())
  assert.equal(page.context().pages().length, pageCount, 'photo opens within the same page')
  assert.equal(await page.locator('.reviews-stage').getAttribute('data-paused'), 'true', 'photo popup pauses the ribbon')
  assert.equal(await page.evaluate(() => getComputedStyle(document.body).overflow), 'hidden', 'background scroll is locked')
  const popupBox = await photoPopup.boundingBox()
  assert(popupBox && popupBox.x >= 0 && popupBox.y >= 0 && popupBox.x + popupBox.width <= 1920 && popupBox.y + popupBox.height <= 1080)
  await page.screenshot({ path: '/tmp/goddess-review-photo-popup-desktop.png' })
  await photoPopup.getByRole('button', { name: 'Закрыть фото', exact: true }).click()
  await photoPopup.waitFor({ state: 'hidden' })
  await page.mouse.move(10, 10)
  await page.waitForTimeout(200)
  assert.equal(await movingTrack.evaluate(element => getComputedStyle(element).animationPlayState), 'running')
  assert.notEqual(await movingTrack.evaluate(element => getComputedStyle(element).transform), stoppedTransform, 'card resumes on pointer leave')
  assert(await page.locator('.reviews-canvas .review-photos button').count() > 0, 'ribbon keeps photos accessible when the review also has video')
  assert.equal(await page.getByRole('link', { name: 'Прочитать все отзывы', exact: true }).getAttribute('href'), '/reviews')
  await page.setViewportSize({ width: 390, height: 844 })
  await page.getByRole('button', { name: /^Прочитать отзыв полностью/ }).click({ position: { x: 64, y: 32 } })
  const dialog = page.locator('.reviews-dialog')
  await dialog.getByText('Браузерная проверка\nСпасибо врачу!', { exact: true }).waitFor()
  assert.equal(await dialog.locator('video').count(), 1)
  assert.equal(await dialog.locator('.review-photos img').count(), 2)
  assert.equal(await dialog.locator('.review-source[aria-label="Яндекс"]').count(), 1)
  assert.equal(await dialog.locator('.review-star-fill').nth(4).evaluate(element => (element as HTMLElement).style.width), '50%')
  const fullPhotoButton = dialog.getByRole('button', { name: 'Открыть фото отзыва 2', exact: true })
  await fullPhotoButton.click()
  await photoPopup.waitFor()
  await photoPopup.locator('img').evaluate(image => image.decode())
  assert.equal(page.context().pages().length, pageCount)
  assert.equal(await photoPopup.locator('img').getAttribute('alt'), 'Фото отзыва 2')
  const mobilePopup = await photoPopup.boundingBox()
  assert(mobilePopup && mobilePopup.x >= 0 && mobilePopup.y >= 0 && mobilePopup.x + mobilePopup.width <= 390 && mobilePopup.y + mobilePopup.height <= 844)
  await page.screenshot({ path: '/tmp/goddess-review-photo-popup-mobile.png' })
  await page.keyboard.press('Escape')
  await photoPopup.waitFor({ state: 'hidden' })
  assert(await dialog.evaluate(element => (element as HTMLDialogElement).open), 'Escape closes the photo and preserves the reviews dialog')
  assert(await fullPhotoButton.evaluate(element => element === document.activeElement), 'focus returns to the photo button')
  await fullPhotoButton.click()
  await photoPopup.waitFor()
  await page.mouse.click(2, 2)
  await photoPopup.waitFor({ state: 'hidden' })
  assert(await dialog.evaluate(element => (element as HTMLDialogElement).open), 'backdrop closes only the photo popup')
  await page.screenshot({ path: '/tmp/goddess-reviews-mobile.png' })
  await page.goto(url + '/admin/')
  await page.getByRole('button', { name: 'Отзывы Оценки, тексты, фото и видео', exact: true }).click()
  await page.getByRole('button', { name: 'Снять с публикации', exact: true }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Снять с публикации', exact: true }).click()
  await page.getByRole('button', { name: 'Опубликовать', exact: true }).waitFor()
  assert.deepEqual((await (await fetch(backend + '/api/v1/reviews')).json()).items, [])
  await page.getByRole('button', { name: 'Редактировать', exact: true }).click()
  await page.getByRole('button', { name: 'Предпросмотр видео', exact: true }).click()
  await page.waitForFunction(() => { const video = document.querySelector('video'); return video && video.readyState >= 1 })
  assert.match((await page.locator('video').getAttribute('src'))!, /^\/api\/admin\/v1\/media\//)
  await page.getByRole('button', {name:'Закрыть видео'}).click()
  assert.equal(await page.getByRole('combobox', { name: 'Источник отзыва', exact: true }).inputValue(), 'yandex')
  assert.equal(await page.getByRole('button', { name: '4 с половиной из 5 звёзд', exact: true }).getAttribute('aria-pressed'), 'true')
  await page.getByRole('combobox', { name: 'Источник отзыва', exact: true }).selectOption('2gis')
  await page.getByRole('button', { name: '3 с половиной из 5 звёзд', exact: true }).click()
  await page.getByRole('textbox', { name: /Текст отзыва/ }).fill('Изменённый отзыв')
  await page.getByRole('button', { name: 'Сохранить', exact: true }).click()
  await page.getByText('Изменённый отзыв', { exact: true }).waitFor()
  await page.getByRole('button', { name: 'Удалить', exact: true }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Удалить', exact: true }).click()
  await page.getByText('Отзывов пока нет.', { exact: true }).waitFor()
  // Render each design variant using the real component and existing local assets.
  const visualRows = ['text', 'mixed', 'video'].map(variant => ({
    ...publicRows[0], variant, author: 'Анастасия', branch: 'Ведущий врач: Якубовская Марьям Маратовна', date: '2026-08-22',
    avatar: 'data:image/jpeg;base64,' + photo.toString('base64'), source: variant === 'mixed' ? 'yandex' : '2gis', rating: 4.5,
    text: variant === 'video' ? '' : "Lorem Ipsum is simply dummy text of the printing and typesetting industry. Lorem Ipsum has been the industry's standard dummy text ever since 1966.",
    photos: [], video: variant === 'text' ? undefined : { ...publicRows[0].video, url: '/test-review.mp4' },
  }))
  await page.route('**/test-review.mp4', route => route.fulfill({ path: join(project, 'backend/test/fixtures/review.mp4'), contentType: 'video/mp4' }))
  await page.setViewportSize({ width: 650, height: 1100 })
  await page.goto(url)
  await page.evaluate(async rows => {
    const [react, dom, { ReviewCard }] = await Promise.all([
      import('/node_modules/.vite/deps/react.js'), import('/node_modules/.vite/deps/react-dom_client.js'), import('/src/features/reviews/components/ReviewCard.tsx'),
    ])
    const { createElement } = react.default ?? react
    const { createRoot } = dom.default ?? dom
    document.body.innerHTML = '<main id="visual"></main>'
    createRoot(document.getElementById('visual')!).render(createElement('div', { style: { display: 'grid', gap: 24, padding: 24, width: 588 } },
      ...rows.map(review => createElement(ReviewCard, { review, key: review.variant }))))
  }, visualRows)
  await page.locator('.review-card').last().waitFor()
  await page.evaluate(() => document.fonts.ready)
  for (const variant of ['text', 'mixed', 'video']) {
    const card = page.locator('.review-card--' + variant)
    const box = await card.boundingBox()
    // Ready 5063:138594 is the compact 540 × 288 variant.
    assert(box && box.width === 540 && box.height === (variant === 'video' ? 377 : 288), JSON.stringify(box))
    assert.equal(await card.locator('.review-star-fill').nth(4).evaluate(element => (element as HTMLElement).style.width), '50%')
    const media = card.locator('.review-video')
    if (variant !== 'text') {
      const mediaBox = await media.boundingBox()
      assert(mediaBox && mediaBox.width === 153 && mediaBox.height === 72, JSON.stringify(mediaBox))
      assert.equal(await card.locator('.review-play img').evaluate(image => getComputedStyle(image).zIndex), '2', 'play icon stays above the glass blur')
      await page.waitForFunction(selector => { const video = document.querySelector<HTMLVideoElement>(selector); return video && video.readyState >= 2 }, '.review-card--' + variant + ' video', { timeout: 10000 })
    }
    await card.locator('img').evaluateAll(images => Promise.all(images.map(image => (image as HTMLImageElement).decode())))
    const broken = await card.locator('img').evaluateAll(images => images.filter(image => !image.complete || !image.naturalWidth).map(image => image.src))
    assert.deepEqual(broken, [], 'all card assets load')
  }
  // Ready 5063:138603 uses a full-width 193px preview and 40px padding on desktop.
  await page.setViewportSize({ width: 1440, height: 1360 })
  const fullVideo = page.locator('.review-card--video')
  const large = await fullVideo.boundingBox()
  const preview = await fullVideo.locator('.review-video').boundingBox()
  assert(large && large.width === 540 && large.height === 409, JSON.stringify(large))
  assert(preview && preview.width === 460 && preview.height === 193, JSON.stringify(preview))
  await page.screenshot({ path: '/tmp/goddess-review-variants.png' })
  assert.deepEqual(failures, [], 'no browser runtime errors')
  console.log('Admin and public site: real photo/video uploads, reordering, preview, publication, hide, edit and confirmed delete passed. Reduced motion passed.')
} catch (error) {
  const page = browser?.contexts()[0]?.pages()[0]
  if (page) {
    await page.screenshot({ path: '/tmp/goddess-ui-failure.png' })
    console.error((await page.locator('body').innerText()).slice(0, 6000))
  }
  throw error
} finally {
  await browser?.close()
  await vite.close()
  await new Promise<void>(resolve => api.close(() => resolve()))
  await pool.end()
  await rm(storage, { recursive: true, force: true })
}
