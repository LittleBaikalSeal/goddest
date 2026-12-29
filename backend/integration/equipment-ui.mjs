import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import test from 'node:test'
import { chromium } from 'playwright'
import { auth, media, origin } from './admin-http.mjs'

test('Equipment editor saves effects, characteristics and links shown on the public page', async t => {
  const browser = await chromium.launch({ executablePath: process.env.REVIEWS_CHROMIUM_PATH })
  t.after(() => browser.close())
  const admin = await browser.newPage({ viewport: { width: 390, height: 844 } })
  const site = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  const errors = []
  for (const page of [admin, site]) {
    page.setDefaultTimeout(10000)
    page.on('pageerror', error => errors.push(error.message))
    await page.route(/^https:/, route => route.abort())
  }
  await admin.addInitScript(initData => {
    window.Telegram = { WebApp: { initData, colorScheme: 'light', ready() {}, expand() {}, onEvent() {}, offEvent() {},
      BackButton: { show() {}, hide() {}, onClick() {}, offClick() {} } } }
  }, auth(1).slice(4))
  const button = name => admin.getByRole('button', { name, exact: true })
  const field = name => admin.getByRole('textbox', { name, exact: true })
  const token = randomUUID().slice(0, 8)
  const save = async () => {
    const response = admin.waitForResponse(r => r.request().method() === 'PUT')
    await button('Сохранить').click()
    const result = await response
    assert.ok(result.ok(), await result.text())
    return result.json()
  }
  const headers = { authorization: auth(1), 'content-type': 'application/json' }
  const api = async (path, body, revision) => {
    const response = await fetch(origin + '/api/admin/v1/' + path, {
      method: revision ? 'PATCH' : 'POST',
      headers: revision ? { ...headers, 'if-match': '"' + revision + '"' } : headers,
      body: JSON.stringify(body),
    })
    assert.ok(response.ok)
    return response.json()
  }
  async function create(path, fields) {
    const draft = await api(path, fields)
    // The clean UI fixture has no catalogue slugs. Set only our own unpublished
    // service to the canonical route before the normal publication lock is set.
    if (path === 'services') {
      const row = await media.pool.query(
        `UPDATE services SET slug='body-contouring'
         WHERE id=$1 AND status='draft' AND NOT EXISTS (SELECT FROM services WHERE slug='body-contouring')
         RETURNING revision`, [draft.id],
      )
      if (row.rowCount) draft.revision = row.rows[0].revision
    }
    return api(path + '/' + draft.id + '/status', { status: 'published' }, draft.revision)
  }
  const service = await create('services', {
    title: 'Проверка ' + token, position: 0, showPrice: true, homePosition: null, cataloguePosition: null,
    priceItemIds: [], priceCategoryIds: [], equipmentIds: [],
    medicalCode: '', description: '', summary: '', cardTitle: '', cardImageId: null,
    heroImageId: null, specialistIds: [], details: [],
  })
  const machines = async () => (await (await fetch(origin + '/api/v1/equipment')).json()).items
  const machine = async () => (await machines()).find(item => item.slug === 'velashape')
  const {title} = await machine()
  const edit = () => button(title).click()
  const select = () => admin.getByRole('checkbox', { name: new RegExp(service.title) })
  await admin.goto(origin + '/admin/')
  await admin.locator('#equipment').click()
  await edit()
  const tag = await field('Характеристика 1').inputValue()
  const effect = await field('Эффект').inputValue()
  await field('Характеристика 1').fill(token)
  await field('Эффект').fill('Эффект ' + token)
  await admin.getByText('Связанные услуги', { exact: true }).click()
  await select().check()
  const updated = await save()
  assert.ok(updated.services.some(item => item.id === service.id))
  await edit()
  assert.equal(await field('Характеристика 1').inputValue(), token)
  assert.equal(await field('Эффект').inputValue(), 'Эффект ' + token)
  await admin.getByText('Связанные услуги', { exact: true }).click()
  assert.ok(await select().isChecked())
  await site.goto(origin + '/equipment/velashape')
  await site.locator('.about-equipment-tags').filter({ hasText: token }).waitFor()
  await site.locator('.about-equipment-copy p').filter({ hasText: token }).waitFor()
  // The current public design links from a direction to its equipment (stage 8.1).
  assert.ok((await machine()).services.some(row => row.id === service.id))
  assert.equal(await site.locator('.equipment-services').count(),0)
  const detail = origin + '/services/' + service.slug
  const link = site.locator('[aria-label="Аппараты для услуги"] a[href="/equipment/velashape"]')
  await site.goto(detail)
  await link.first().click()
  await site.waitForURL(origin + '/equipment/velashape')
  await field('Характеристика 1').fill(tag)
  await field('Эффект').fill(effect)
  await select().uncheck()
  const restored = await save()
  assert.ok(!restored.services.some(item => item.id === service.id))
  assert.ok(!(await machine()).services.some(row => row.id === service.id))
  await site.goto(detail)
  await site.locator('.treatment-copy h2, .procedure-hero h1').first().waitFor()
  assert.equal(await link.count(), 0)
  assert.ok(service.slug === service.id || service.slug === 'body-contouring')
  {
    await admin.goto(origin + '/admin/')
    await admin.locator('#services').click()
    await admin.getByText(service.title, { exact: true }).click()
    await field('Об услуге').fill('Описание ' + token)
    await admin.locator('summary').filter({ hasText: 'Характеристики' }).click()
    await button('Добавить характеристику').click()
    await field('Название характеристики 1').fill('Метка')
    await field('Значение характеристики 1').fill(token)
    const changed = await save()
    assert.deepEqual(changed.characteristics, [{ name: 'Метка', value: token }])
    await site.goto(origin + '/services/' + service.slug)
    await site.locator('.procedure-characteristics dd').filter({ hasText: token }).waitFor()
    await site.locator('#service-info summary').click()
    await site.locator('#service-info .info-row-details p').filter({ hasText: token }).waitFor()
    await button('← Назад').click()
    await admin.getByText(service.title, { exact: true }).click()
    await admin.locator('summary').filter({ hasText: 'Характеристики' }).click()
    assert.equal(await field('Значение характеристики 1').inputValue(), token)
    await button('Убрать характеристику 1').click()
    const cleared = await save()
    assert.deepEqual(cleared.characteristics, [])
    await site.reload()
    await site.locator('#service-info').waitFor()
    assert.equal(await site.locator('.procedure-characteristics').count(), 0)
    const removed = await fetch(origin + '/api/admin/v1/services/' + service.id, {
      method: 'DELETE', headers: { ...headers, 'if-match': '"' + cleared.revision + '"' },
    })
    assert.equal(removed.status, 204)
  }
  assert.deepEqual(errors, [])
})
