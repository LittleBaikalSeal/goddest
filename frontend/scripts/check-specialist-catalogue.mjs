import assert from 'node:assert/strict'
import { chromium } from 'playwright'

const base = new URL(process.env.TEST_URL || 'http://127.0.0.1:5173/')
const read = async path => (await (await fetch(new URL(path, base))).json()).items
const people = await read('/api/v1/specialists')
const reviews = await read('/api/v1/reviews')
const linked = person => reviews.filter(item => item.specialistIds.includes(person.id))
const complete = people.find(person => person.video && person.practiceStartYear && linked(person).length)
assert.ok(complete, 'Use a catalogue with a video, experience and published reviews on the same profile')
const other = people.find(person => person.id !== complete.id)
assert.ok(other, 'The list should have more than one profile')

function near(value, expected, message) {
  assert.ok(Math.abs(value - expected) < 1, message + ': ' + value + ' vs ' + expected)
}

async function measure(card) {
  return card.evaluate(stage => {
    const origin = stage.getBoundingClientRect()
    const box = selector => {
      const rect = stage.querySelector(selector)?.getBoundingClientRect()
      if (rect) return { y: rect.top - origin.top, right: rect.right - origin.left, width: rect.width }
    }
    return {
      practice: box('.specialist-experience'), value: box('.specialist-experience span:last-child'),
      rating: box('.specialist-reviews'), count: box('.specialist-review-count'), video: box('.specialist-video'),
      photo: box('.specialist-primary'), controls: box('.specialist-controls'), tags: box('.specialist-home-tags'), star: box('.review-star'),
    }
  })
}

async function checkCatalogue(browser) {
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } })
  await page.goto(new URL('/specialists', base).href)
  const cards = page.locator('.specialists-stage')
  await cards.last().waitFor({ state: 'attached' })
  assert.equal(await cards.count(), people.length)
  for (const [index, person] of people.entries()) {
    const card = cards.nth(index)
    await card.scrollIntoViewIfNeeded()
    const play = card.locator('.specialist-video button.glass-arrow')
    assert.equal(await play.isEnabled(), Boolean(person.video))
    const { end, roles, clipped } = await card.evaluate(async stage => {
      const photo = stage.querySelector('.specialist-primary')
      await photo.decode()
      await document.fonts.ready
      const rect = photo.getBoundingClientRect()
      const hidden = Math.max(0, stage.getBoundingClientRect().top - rect.top)
      // Transparent padding may extend outside the stage. Check the actual pixels.
      const canvas = document.createElement('canvas')
      canvas.width = photo.naturalWidth
      canvas.height = Math.ceil(hidden * photo.naturalHeight / rect.height)
      const context = canvas.getContext('2d')
      context.drawImage(photo, 0, 0)
      const clipped = canvas.height > 0 && context.getImageData(0, 0, canvas.width, canvas.height)
        .data.some((value, i) => i % 4 === 3 && value > 127)
      const roles = [...stage.querySelectorAll('.specialist-home-tags span')].map(tag => {
        const { left, right, top } = tag.getBoundingClientRect()
        return { left, right, top }
      })
      return { end: stage.querySelector('h3').getBoundingClientRect().right, roles, clipped }
    })
    assert.equal(clipped, false, 'Portrait clipped at the top: ' + person.surname)
    assert.equal(roles.length, person.tags.length)
    if (roles.length) near(roles.at(-1).right, end, 'specialties aligned with the name')
    for (let i = 1; i < roles.length; i++) {
      if (roles[i].top === roles[i - 1].top) near(roles[i].left - roles[i - 1].right, 128, 'specialty gap')
    }
  }
  await page.close()
  console.log(people.length, 'portraits, previews and specialty groups checked at 1920')
}

// Remove individual fields from real GET responses in this browser only.
async function checkVariants(browser, width) {
  const desktop = width >= 960
  const page = await browser.newPage({ viewport: { width, height: 1000 } })
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  let practice, rating, video, portrait
  await page.route('**/api/v1/specialists', route => {
    const profile = {
      ...complete,
      isDoctor: false,
      tags: practice && rating && video ? complete.tags : [],
      practiceStartYear: practice ? complete.practiceStartYear : null,
      video: video ? complete.video : null,
    }
    return route.fulfill({ json: { items: desktop ? [other, profile] : [profile, other] } })
  })
  await page.route('**/api/v1/reviews', route => route.fulfill({ json: { items: rating ? linked(complete) : [] } }))

  for (let mask = 7; mask >= 0; mask--) {
    practice = Boolean(mask & 1)
    rating = Boolean(mask & 2)
    video = Boolean(mask & 4)
    await page.goto(new URL('/specialists', base).href)
    const card = page.locator('.specialists-stage').nth(desktop ? 1 : 0)
    await card.locator('.specialist-primary').evaluate(img => img.decode())
    await card.scrollIntoViewIfNeeded()
    if (rating) await card.locator('.specialist-reviews').waitFor()
    await page.evaluate(() => document.fonts.ready)
    const boxes = await measure(card)
    portrait ??= boxes.photo
    assert.deepEqual(boxes.photo, portrait, 'Optional fields must not shift the portrait')
    const scale = width / 1920
    assert.equal(!!boxes.practice, practice)
    const play = card.locator('.specialist-video button.glass-arrow')
    assert.ok(boxes.video)
    assert.equal(await play.isEnabled(), video)
    if (!video) {
      await card.locator('.specialist-video-still').evaluate(img => img.decode())
      await play.click({ force: true })
      assert.equal(await card.locator('dialog[open], video').count(), 0)
    }
    assert.equal(!!boxes.rating, rating)
    if (practice) {
      near(boxes.practice.y, desktop ? 716 * scale : 118, 'experience')
      near(boxes.value.y, desktop ? 780 * scale : 118, 'years')
      if (desktop) near(boxes.practice.right, boxes.tags.right, 'column end')
    }
    if (rating) {
      near(boxes.rating.y, desktop ? 932 * scale : 138, 'rating')
      near(boxes.count.y, desktop ? 996 * scale : 138, 'count')
      near(boxes.star.width, desktop ? 24 * scale : 16, 'star')
      if (desktop && practice) near(boxes.count.right, boxes.practice.right, 'right edge')
    }
    if (!desktop) near(boxes.controls.y, 548, 'actions')
    // The preview and its disabled state use the same frame.
    const diameter = desktop ? 316 * scale : Math.min(126, width * .33)
    near(boxes.video.y, desktop ? 716 * scale : 398 - diameter, 'video')
    near(boxes.video.width, diameter, 'video width')
    if (mask === 7) {
      const button = card.locator('.specialist-reviews')
      await button.focus()
      await page.keyboard.press('Enter')
      await card.locator('dialog[open] .review-card').first().waitFor()
      assert.equal(await card.locator('dialog[open] .review-card').count(), linked(complete).length)
      await page.keyboard.press('Escape')
      await card.locator('.specialist-video button.glass-arrow').click()
      await card.locator('dialog[open] video').waitFor()
      await page.keyboard.press('Escape')
      assert.equal(await card.locator('dialog[open]').count(), 0)
    }
  }
  assert.deepEqual(errors, [])
  await page.close()
  console.log(width, '8 combinations and both dialogs passed')
}

// The previous portrait remains mounted while fading out. Its position
// must belong to that portrait, even if the new slide has a different layout.
async function checkTransitions(browser) {
  const page = await browser.newPage({ viewport: { width: 390, height: 1000 } })
  await page.goto(new URL('/specialists', base).href)
  const stage = page.locator('.specialists-stage')
  await stage.locator('.specialist-primary').evaluate(img => img.decode())
  await page.evaluate(() => document.fonts.ready)
  const next = page.getByRole('button', { name: 'Следующий специалист' })
  for (let i = 0; i < people.length; i++) {
    await stage.evaluate(el => {
      const current = el.querySelector('.specialist-primary')
      const left = current.getBoundingClientRect().left
      current.addEventListener('animationstart', () => {
        el.dataset.drift = String(current.getBoundingClientRect().left - left)
      }, { once: true })
      delete el.dataset.drift
    })
    await next.click()
    const target = people[(i + 1) % people.length]
    await stage.locator('a.specialist-name[href$="' + target.id + '"]').waitFor()
    await stage.locator('.portrait-exit').waitFor({ state: 'detached' })
    assert.equal(await stage.getAttribute('data-drift'), '0', 'Portrait moved at index ' + i)
  }
  await page.close()
  console.log(people.length, 'carousel transitions passed including wraparound')
}

const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
try {
  await checkCatalogue(browser)
  await checkTransitions(browser)
  for (const width of [1920, 1280, 768, 390, 320]) await checkVariants(browser, width)
} finally {
  await browser.close()
}
