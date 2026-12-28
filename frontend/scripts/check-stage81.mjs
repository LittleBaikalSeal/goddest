// Read-only acceptance on the local site. VK is intercepted before any external request.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'

const baseURL = 'http://127.0.0.1:5173'
const get = async name => (await (await fetch(baseURL + '/api/v1/' + name)).json()).items
const equipment = await get('equipment')
const people = await get('specialists')
const reviews = await get('reviews')
assert.equal(equipment.length, 15)
assert.ok(!reviews.some(r => r.isDemo))
const browser = await chromium.launch()
const shots = process.env.STAGE81_SHOTS
const errors = []
async function open(width, path, touch = false) {
  const page = await browser.newPage({ baseURL, viewport: { width, height: 900 }, isMobile: touch, hasTouch: touch, reducedMotion: 'reduce' })
  page.on('pageerror', e => errors.push(e.name))
  page.setDefaultTimeout(9000)
  await page.route('https://vkvideo.ru/**', route =>
    route.fulfill({ contentType: 'text/html', body: '<p>VK placeholder for automated checks</p>' }))
  await page.goto(path, { waitUntil: 'domcontentloaded' })
  await page.evaluate(() => document.fonts.ready)
  return page
}

const snap = async (target, key) => {
  if (shots) await target.screenshot({ path: shots + '/' + key + '.png' })
}
const region = '[role="region"][aria-label="Оборудование клиники"]'
const active = region + ' .about-carousel-slide:not([inert]) .about-equipment-card'

async function cards(width) {
  const mobile = width < 960
  const page = await open(width, '/about', mobile)
  const deck = page.locator(region)
  const card = page.locator(active)
  const link = card.locator('a')
  await deck.scrollIntoViewIfNeeded()
  await page.evaluate(() => document.fonts.ready)
  for (const [i, machine] of equipment.entries()) {
    await page.locator(active + '[data-scene="' + machine.slug + '"]').waitFor()
    assert.equal(await link.getAttribute('href'), '/equipment/' + machine.slug)
    const issue = await card.evaluate((el, mobile) => {
      const row = el.querySelector('ul')
      const title = el.querySelector('h2,h3')
      const effect = el.querySelector('p')
      const rect = n => n.getBoundingClientRect()
      const box = rect(el)
      const group = [title, row, effect].filter(Boolean)
      if (document.documentElement.scrollWidth > innerWidth + 1) return 'body overflow'
      for (const item of group) {
        const r = rect(item)
        if (r.left < box.left - 1 || r.right > box.right + 1 || r.top < box.top - 1 || r.bottom > box.bottom + 1 ||
          item.scrollWidth > item.clientWidth + 1) return 'text overflow ' + item.tagName
      }
      if (mobile) {
        if (rect(el.querySelector('.about-machine')).top < rect(row ?? title).bottom) return 'machine over text'
        if (getComputedStyle(title).textAlign !== 'center') return 'mobile title alignment'
        if (innerWidth === 390 && Math.abs(box.width - 342) > 1) return 'mobile card width'
      }
      if (row) {
        if (mobile ? rect(title).bottom + 7 > rect(row).top : rect(row).bottom > rect(title).top) return 'tags overlap'
        const tags = [...row.children].map(rect)
        const gap = parseFloat(getComputedStyle(row).columnGap)
        if (mobile && tags.length === 1) {
          if (Math.abs(tags[0].left + tags[0].right - box.left - box.right) > 1) return 'single tag alignment'
        } else if (mobile) {
          for (const top of new Set(tags.map(r => r.top))) {
            const line = tags.filter(r => r.top === top)
            if (Math.abs(line[0].left - rect(title).left) > 1) return 'mobile tag start'
            if (line.length === 1) continue
            if (Math.abs(line.at(-1).right - rect(title).right) > 1) return 'mobile tag end'
            const spacing = line[1].left - line[0].right
            if (spacing < gap - 1 || line.slice(1).some((r, i) => Math.abs(r.left - line[i].right - spacing) > 1)) return 'mobile tag spacing'
          }
        } else {
          if (Math.abs(Math.max(...tags.map(r => r.right)) - rect(title).right) > 1) return 'right edge'
          for (let j = 1; j < tags.length; j++) {
            const prev = tags[j-1], curr = tags[j]
            if (prev.top === curr.top && Math.abs(curr.left - prev.right - gap) > 1) return 'tag gap'
          }
        }
      }
      if (effect && Math.max(rect(title).bottom, row ? rect(row).bottom : 0) >= rect(effect).top) return 'effect overlap'
      const tree = getComputedStyle(el, '::before')
      if (!tree.backgroundImage.includes('wood') || tree.pointerEvents !== 'none' ||
        getComputedStyle(el).isolation !== 'isolate') return 'wood layer'
      if (!mobile && getComputedStyle(document.elementFromPoint(box.left + box.width/2, box.top + box.height/2)).cursor === 'pointer') return 'cursor'
    }, mobile)
    assert.ok(!issue, width + ' ' + machine.slug + ' ' + issue)
    if (i === 0 || machine.slug === 'revixan' || machine.slug === 'candela') await snap(card, width + '-' + machine.slug)
    if (i < equipment.length - 1) await deck.press('ArrowRight')
  }
  console.log('Geometry', width, equipment.length)
  if (mobile && width === 390) {
    const box = await card.boundingBox()
    const cdp = await page.context().newCDPSession(page)
    const gestures = [['touchStart', .82], ['touchMove', .64], ['touchMove', .43],
      ['touchMove', .23], ['touchMove', .15], ['touchEnd', 0]]
    for (const [type, fraction] of gestures) {
      // Model separate frames, otherwise Chromium sees a zero-duration fling.
      await page.waitForTimeout(80)
      await cdp.send('Input.dispatchTouchEvent', { type, touchPoints: fraction ?
        [{ x: box.x + box.width * fraction, y: box.y + box.height * .44 }] : [] })
    }
    await page.locator(active + '[data-scene="' + equipment[0].slug + '"]').waitFor()
    // Allow Chromium to dispatch a delayed compatibility click before testing the next gesture.
    await page.waitForTimeout(400)
    assert.equal(new URL(page.url()).pathname, '/about')
    assert.ok(await link.evaluate(a => {
      const r = a.getBoundingClientRect()
      return document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) === a
    }))
    await link.tap()
    await page.waitForURL('**/equipment/' + equipment[0].slug)
    console.log('Touch swipe and tap OK')
  }
  if (!mobile) {
    const box = await card.boundingBox()
    for (const [x, y] of [[.5,.4],[.2,.06],[.24,.2],[.45,.84]]) {
      await page.mouse.click(box.x + x * box.width, box.y + y * box.height)
      assert.equal(new URL(page.url()).pathname, '/about')
    }
    await page.mouse.move(0,0)
    const bounds = await link.boundingBox()
    const shadow = () => link.evaluate(el => getComputedStyle(el).boxShadow)
    const initial = await shadow()
    await link.hover()
    const hover = await shadow()
    assert.notEqual(initial, hover)
    await page.mouse.down()
    assert.notEqual(hover, await shadow())
    await page.mouse.move(0,0)
    await page.mouse.up()
    await deck.focus()
    await page.keyboard.press('Tab')
    assert.ok(await link.evaluate(a => a.matches(':focus-visible') && getComputedStyle(a).outlineStyle !== 'none'))
    assert.deepEqual(await link.boundingBox(), bounds)
    await page.keyboard.press('Enter')
    await page.waitForURL('**/equipment/' + equipment.at(-1).slug)
    console.log('Desktop interaction OK')
  }
  await page.close()
}
async function loyaltyLayers(width) {
  const page = await open(width, '/loyalty', width < 960)
  const cards = page.locator('.bonus-card')
  await page.locator('.bonus-scene').evaluate(el => el.scrollIntoView({ block: 'center' }))
  await page.evaluate(() => document.fonts.ready)
  assert.equal(await cards.count(), 3)
  for (const index of [1, 2, 0]) {
    const card = cards.nth(index)
    await page.waitForFunction(el => el.style.zIndex === '100', await card.elementHandle())
    await checkCardLight(page, card, '.bonus-metal', .55)
    await card.press('Enter')
    await card.locator('.bonus-back canvas').waitFor()
    await checkCardLight(page, card, '.bonus-back', .65)
    await card.press('ArrowRight')
  }
  console.log('Loyalty layers', width)
  await page.close()
}

async function checkCardLight(page, card, side, woodY) {
  const box = await card.boundingBox()
  // The two crops have different opaque areas. Avoid the text and transparent edges.
  const sample = (x, y) => page.screenshot({ clip: {
    x: Math.round(box.x + x * box.width) - 5, y: Math.round(box.y + y * box.height) - 5, width: 10, height: 10,
  } })
  const frame = async color => {
    await card.locator(side + ' canvas').evaluate((canvas, color) => {
      const ctx = canvas.getContext('2d')
      ctx.fillStyle = color
      ctx.fillRect(0, 0, canvas.width, canvas.height)
    }, color)
    return { wood: await sample(.5, woodY), metal: await sample(.25, .12) }
  }
  const dark = await frame('black')
  const light = await frame('white')
  assert.ok(dark.wood.equals(light.wood), side + ': light affected the wood')
  assert.ok(!dark.metal.equals(light.metal), side + ': light hidden on bare metal')
}

async function checkStats(stage, person) {
  await stage.scrollIntoViewIfNeeded()
  const personal = reviews.filter(r => r.specialistIds.includes(person.id))
  const rated = personal.filter(r => r.rating !== null)
  const age = stage.locator('.specialist-experience > span:last-child')
  if (person.practiceStartYear) {
    const year = await stage.evaluate(() => new Date().getFullYear())
    assert.equal(parseInt(await age.innerText()), year - person.practiceStartYear)
  } else assert.equal(await age.count(), 0)
  const count = stage.locator('.specialist-review-count')
  if (personal.length) assert.equal(parseInt(await count.innerText()), personal.length)
  else assert.equal(await count.count(), 0)
  const rating = stage.locator('.linked-rating > span:first-child')
  if (rated.length) {
    const mean = rated.reduce((n, r) => n + r.rating, 0) / rated.length
    assert.equal(Number((await rating.innerText()).replace(',', '.')), Math.round(mean * 10) / 10)
  } else assert.equal(await rating.count(), 0)
  assert.equal(await stage.locator('.specialist-video').count(), Number(person.isDoctor && !!person.video))
}
async function profiles(width) {
  const page = await open(width, '/')
  const stage = page.locator('#specialists .specialists-stage')
  await stage.scrollIntoViewIfNeeded()
  await page.locator('#specialists .specialist-review-count').first().waitFor()
  for (const [i, person] of people.entries()) {
    await stage.locator('a.specialist-name[href$="/' + person.id + '"]').waitFor()
    await checkStats(stage, person)
    if (i === 0) {
      await snap(stage, 'home-' + width)
      await stage.locator('.specialist-reviews').click()
      const dialog = page.locator('.reviews-dialog[open]')
      await dialog.waitFor()
      assert.equal(await dialog.locator('.review-card').count(), reviews.filter(r => r.specialistIds.includes(person.id)).length)
      assert.equal(await dialog.locator('.review-author-copy p').count(), 0)
      await page.keyboard.press('Escape')
      await dialog.waitFor({state:'hidden'})
    }
    await stage.locator('button[aria-label^="Показать специалиста"],button[aria-label="Следующий специалист"]').click()
  }
  console.log('Home stats', width, people.length)
  await page.goto('/specialists')
  await page.locator('.specialist-review-count').first().waitFor()
  for (const [i, person] of people.entries()) {
    const profile = page.locator('.specialists-stage').nth(width < 960 ? 0 : i)
    await profile.locator('a.specialist-name[href$="/' + person.id + '"]').waitFor({state:'attached'})
    await checkStats(profile, person)
    if (width < 960) await profile.getByRole('button',{name:'Следующий специалист'}).click()
  }
  console.log('Catalogue stats', width, people.length)
  const doctors = people.filter(p => p.video)
  assert.equal(doctors.length, 3)
  for(const [i, person] of doctors.entries()) {
    assert.ok(person.isDoctor && person.video.startsWith('https://vkvideo.ru/video'))
    await page.goto('/specialists/' + person.id)
    const button = page.locator('.specialist-video button')
    await button.waitFor()
    await button.scrollIntoViewIfNeeded()
    assert.equal(await page.locator('iframe').count(),0)
    await button.focus()
    const offset = await page.evaluate(() => scrollY)
    await button.click()
    await page.frameLocator('.video-dialog iframe').locator('p').waitFor()
    const frame = new URL(await page.locator('.video-dialog iframe').getAttribute('src'))
    assert.equal('https://vkvideo.ru/video' + frame.searchParams.get('oid') + '_' + frame.searchParams.get('id'),person.video)
    if (i===0) await page.keyboard.press('Escape')
    if (i===1) await page.locator('.video-close').click()
    if (i===2) await page.mouse.click(5,5)
    await page.locator('.video-dialog').waitFor({state:'detached'})
    assert.ok(await button.evaluate(b => document.activeElement === b))
    assert.ok(Math.abs((await page.evaluate(() => scrollY)) - offset) < 2)
  }
  await page.locator('.specialist-video button').click()
  await page.evaluate(() => window.dispatchEvent(new Event('offline')))
  await page.locator('.video-screen [role=status]').waitFor()
  await page.keyboard.press('Escape')
  console.log('VK embeds intercepted, focus, scroll and offline', width)
  await page.goto('/reviews')
  await page.locator('.review-catalogue .review-card').first().waitFor()
  assert.equal(await page.locator('.review-catalogue .review-author-copy p').count(), 0)
  assert.equal(await page.locator('.platform-rating').count(), 0)
  await page.close()
}
async function detailPages() {
  const page = await open(1440, '/equipment/' + equipment[0].slug)
  for (const machine of equipment) {
    await page.goto('/equipment/' + machine.slug)
    await page.locator('.about-equipment-card[data-scene="' + machine.slug + '"]').first().waitFor()
    assert.equal(await page.locator('.equipment-services,nav[aria-label="Связанные услуги"]').count(),0)
    await page.locator('.promo-card').first().waitFor()
  }
  console.log('Detail pages',equipment.length)
  await page.close()
}

async function run() {
  for (const width of [390,1920]) await loyaltyLayers(width)
  for (const width of [390,1440]) await profiles(width)
  await detailPages()
  for (const width of [320,360,375,390,414,430,1440]) await cards(width)
}
try { await run(); assert.deepEqual(errors, []) } finally { await browser.close() }
