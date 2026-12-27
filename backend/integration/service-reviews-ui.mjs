// Requires built frontend/backend, isolated PostgreSQL + MinIO, published acne
// and seed-demo-reviews.mjs create (see ../DEMO-REVIEWS.md). Never run in dev.
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import test from 'node:test'
import { chromium } from 'playwright'
import sharp from 'sharp'
import { auth, media, origin } from './admin-http.mjs'

async function publicReviews() {
  const response = await fetch(origin + '/api/v1/reviews')
  assert.equal(response.status, 200)
  return (await response.json()).items
}

async function submit(admin, method, path, button) {
  const saved = admin.waitForResponse(response =>
    response.request().method() === method && response.url() === origin + '/api/admin/v1/' + path)
  await button.click()
  const response = await saved
  assert.ok(response.ok(), await response.text())
  return response.json()
}

async function checkRating(site, selector, reviews) {
  const rating = site.locator(selector)
  const average = Math.round(Number((reviews.reduce((sum, review) => sum + review.rating, 0) / reviews.length).toFixed(12)) * 10) / 10
  const suffix = { one: 'отзыв', few: 'отзыва', many: 'отзывов' }[new Intl.PluralRules('ru').select(reviews.length)]
  const count = await rating.locator('.specialist-review-count').textContent()
  assert.equal(count.trim(), `${reviews.length} ${suffix}`)
  assert.equal(await rating.locator('.linked-rating > span:first-child').textContent(), average.toFixed(1).replace('.', ','))
  assert.equal(await rating.locator('.review-stars').getAttribute('aria-label'), `${average} из 5 звёзд`)
  assert.equal(await rating.locator('.review-star').count(), 5)
  const demoCount = reviews.filter(review => review.isDemo).length
  const badge = rating.locator('.rating-demo')
  if (demoCount) {
    assert.ok(await badge.isVisible())
    assert.equal(await badge.textContent(), demoCount === reviews.length ? 'Тестовые' : 'Есть тестовые')
  } else assert.equal(await badge.count(), 0)
  await rating.click()
  const cards = site.locator('dialog[open] .review-card')
  await cards.first().waitFor()
  assert.equal(await cards.count(), reviews.length)
  assert.equal(await cards.getByText('Тестовый отзыв', { exact: true }).count(), demoCount)
  return cards
}

test('Mobile admin links one review to a service, a synthetic specialist or both and updates public ratings', async t => {
  assert.equal(process.env.TEST_ISOLATED, 'yes')
  assert.equal(process.env.NODE_ENV, 'development')
  assert.equal(process.env.PGDATABASE, 'goddess_serviceqa')
  assert.equal((await media.pool.query('SELECT current_database() AS name')).rows[0].name, 'goddess_serviceqa')
  const { services } = await (await fetch(origin + '/api/v1/catalogue')).json()
  const service = services.find(item => item.slug === 'acne')
  assert.ok(service, 'Сначала опубликуйте услугу acne в изолированном каталоге')
  const baseline = (await publicReviews()).filter(review => review.serviceIds.includes(service.id))
  const demo = baseline.find(review => review.isDemo)
  assert.ok(demo, 'Сначала создайте тестовые отзывы для acne в изолированном каталоге')

  const browser = await chromium.launch({ executablePath: process.env.REVIEWS_CHROMIUM_PATH })
  t.after(() => browser.close())
  const admin = await browser.newPage({ viewport: { width: 390, height: 844 } })
  const site = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  const errors = []
  for (const page of [admin, site]) {
    page.setDefaultTimeout(8000)
    page.on('pageerror', error => errors.push(error.message))
    await page.route(/^https:/, route => route.abort())
  }
  await admin.addInitScript(initData => {
    window.Telegram = { WebApp: { initData, colorScheme: 'light', ready() {}, expand() {}, onEvent() {}, offEvent() {},
      BackButton: { show() {}, hide() {}, onClick() {}, offClick() {} } } }
  }, auth(1).slice(4))
  const token = randomUUID().slice(0, 8)
  const surname = 'Тест' + token
  const author = 'Автор' + token
  const button = (name, scope = admin) => scope.getByRole('button', { name, exact: true })
  const field = name => admin.getByLabel(name, { exact: true })
  const fold = title => admin.locator('summary').filter({ hasText: title }).click()
  const review = admin.locator('article').filter({ hasText: author })
  const edit = () => button('Редактировать', review).click()
  const write = async (item, method, control) => {
    const path = 'reviews/' + item.id + (method === 'PATCH' ? '/status' : '')
    const result = await submit(admin, method, path, control)
    assert.equal(result.id, item.id)
    assert.notEqual(result.revision, item.revision)
    return result
  }

  await admin.goto(origin + '/admin/')
  await admin.locator('#specialists').click()
  await button('Добавить специалиста').click()
  await field('Фамилия').fill(surname)
  await field('Имя и отчество').fill('Проверка')
  await field('Портрет').setInputFiles({
    name: 'portrait.png', mimeType: 'image/png',
    buffer: await sharp({ create: { width: 80, height: 120, channels: 4, background: 'blue' } }).png().toBuffer(),
  })
  await admin.getByText('Портрет загружен.', { exact: false }).waitFor()
  const person = await submit(admin, 'POST', 'specialists', button('Сохранить'))
  let draft
  t.after(async () => {
    if (draft) await media.pool.query('DELETE FROM reviews WHERE id=$1 AND author=$2', [draft.id, author])
    await media.pool.query('DELETE FROM specialists WHERE id=$1 AND surname=$2', [person.id, surname])
  })
  await submit(admin, 'PATCH', 'specialists/' + person.id + '/status', button('Опубликовать'))

  await admin.goto(origin + '/admin/')
  await admin.locator('#reviews').click()
  const marked = admin.locator('article').filter({ hasText: demo.author }).filter({ hasText: 'Тестовый отзыв' })
  await button('Редактировать', marked).click()
  await fold('Услуги')
  assert.ok(await admin.getByRole('radio', { name: service.title, exact: true }).isChecked())
  assert.equal(await admin.locator('input[name=specialistIds]').count(), 0)
  await button('← Назад').click()
  await button('Добавить отзыв').click()
  await field('Автор *').fill(author)
  await field('Текст отзыва').fill('Проверка связей отзыва в изолированной базе ' + token)
  await button('4 из 5 звёзд').click()
  await fold('Услуги')
  const link = admin.getByRole('checkbox', { name: service.title, exact: true })
  await link.check()
  draft = await submit(admin, 'POST', 'reviews', button('Сохранить'))
  assert.equal(draft.status, 'pending')
  assert.equal(draft.isDemo, false)
  assert.deepEqual(draft.serviceIds, [service.id])
  assert.deepEqual(draft.specialistIds, [])
  assert.equal((await publicReviews()).some(item => item.id === draft.id), false)
  assert.doesNotMatch(await review.textContent(), /Тестовый отзыв/)

  async function checkService(published) {
    await site.goto(origin + '/services/acne')
    const expected = published ? [...baseline, draft] : baseline
    const cards = await checkRating(site, '.service-reviews', expected)
    assert.equal(await cards.filter({ hasText: author }).count(), published ? 1 : 0)
  }
  async function checkSpecialist() {
    await site.goto(origin + '/specialists/' + person.id)
    const cards = await checkRating(site, '.specialist-reviews', [draft])
    assert.equal(await cards.filter({ hasText: author }).count(), 1)
  }

  await checkService(false)
  await button('Опубликовать', review).click()
  const live = await write(draft, 'PATCH', button('Подтвердить публикацию'))
  assert.equal(live.status, 'published')
  await checkService(true)

  await edit()
  await fold('Услуги')
  await link.uncheck()
  await fold('Специалисты')
  await admin.getByRole('checkbox', { name: surname + ' Проверка', exact: true }).check()
  const specialistOnly = await write(live, 'PUT', button('Сохранить'))
  assert.deepEqual(specialistOnly.serviceIds, [])
  assert.deepEqual(specialistOnly.specialistIds, [person.id])
  await checkService(false)
  await checkSpecialist()

  await edit()
  await fold('Услуги')
  await link.check()
  const both = await write(specialistOnly, 'PUT', button('Сохранить'))
  const copies = (await publicReviews()).filter(item => item.author === author)
  assert.equal(copies.length, 1)
  assert.equal(copies[0].id, draft.id)
  assert.deepEqual(copies[0].specialistIds, [person.id])
  assert.deepEqual(copies[0].serviceIds, [service.id])
  await checkService(true)
  await checkSpecialist()
  await site.goto(origin + '/reviews')
  await site.getByLabel('Найти отзыв').fill(author)
  await site.locator('.review-card').filter({ hasText: author }).waitFor()
  assert.equal(await site.locator('.review-catalogue-grid .review-card').count(), 1)

  await button('Снять с публикации', review).click()
  const hidden = await write(both, 'PATCH', button('Снять с публикации', admin.getByRole('dialog')))
  assert.equal(hidden.status, 'hidden')
  assert.equal((await publicReviews()).some(item => item.id === draft.id), false)
  await checkService(false)
  await site.goto(origin + '/reviews')
  await site.getByLabel('Найти отзыв').fill(author)
  await site.getByText('Отзывы не найдены.', { exact: true }).waitFor()
  assert.deepEqual(errors, [])
})
