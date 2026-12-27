import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import test from 'node:test'
import { chromium } from 'playwright'
import sharp from 'sharp'
import { auth, origin } from './admin-http.mjs'
test('Services and prices from mobile Mini App to public site', async (t) => {
  const browser = await chromium.launch({ executablePath: process.env.REVIEWS_CHROMIUM_PATH })
  t.after(() => browser.close())
  const admin = await browser.newPage({ viewport: { width: 390, height: 844 } })
  const site = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  const errors = []
  for (const page of [admin, site]) {
    page.setDefaultTimeout(6000)
    page.on('pageerror', (error) => errors.push(error.message))
    await page.route(/^https:/, (route) => route.abort())
  }
  await admin.addInitScript((initData) => {
    window.Telegram = {
      WebApp: {
        initData,
        colorScheme: 'light',
        ready() {},
        expand() {},
        onEvent() {},
        offEvent() {},
        BackButton: { show() {}, hide() {}, onClick() {}, offClick() {} },
      },
    }
  }, auth(1).slice(4))
  const token = randomUUID().slice(0, 8)
  const button = (name) => admin.getByRole('button', { name, exact: true })
  const field = (name) => admin.getByLabel(name, { exact: true })
  const save = async () => {
    const event = admin.waitForResponse(
      (r) => ['POST', 'PUT'].includes(r.request().method()) && r.url().includes('/api/admin/v1/') && !r.url().endsWith('/preview'),
    )
    await button('Сохранить').click()
    const result = await event
    assert.ok(result.ok(), await result.text())
    return result.json()
  }
  const fold = (text) => admin.locator('summary').filter({ hasText: text }).first().click()
  async function publish() {
    await button('Опубликовать').click()
    await admin.locator('summary').filter({ hasText: 'Другие действия' }).waitFor()
    await button('← Назад').click()
  }
  const section = async id => {
    await admin.goto(origin + '/admin/')
    await admin.locator('#' + id).click()
  }
  const input = name => admin.locator('input[name="' + name + '"]')
  const upload = async (label, background = 'green') => {
    const thumbnail = admin.locator('img[alt="' + label + '"]')
    const before = await thumbnail.count() ? await thumbnail.getAttribute('src') : null
    await field(label).setInputFiles({
      name: 'portrait.png',
      mimeType: 'image/png',
      buffer: await sharp({ create: { width: 160, height: 120, channels: 3, background } }).png().toBuffer(),
    })
    const editor = admin.getByRole('dialog', { name: 'Предпросмотр фото' })
    await editor.getByRole('button', { name: 'Телефон', exact: true }).click()
    await editor.getByRole('slider').fill('125')
    await editor.getByRole('button', { name: 'Применить', exact: true }).click()
    if (before) await admin.waitForFunction(([label, old]) =>
      [...document.images].some(img => img.alt === label && img.src !== old), [label, before])
    await thumbnail.evaluate(img => img.decode())
    assert.deepEqual(await thumbnail.evaluate(img => [img.naturalWidth, img.naturalHeight]), [128, 96])
  }
  const category = async type => {
    await section(type)
    await button('Категории').click()
    await button('Добавить категорию').click()
    await input('title').fill(token)
    if (type === 'prices') await upload('Фото категории')
    const result = await save()
    await publish()
    await button('← Назад').click()
    return result.id
  }
  const priceCategory = await category('prices')
  const assign = () => field('Добавить категорию прайса').selectOption(priceCategory)
  const title = 'Тариф ' + token
  const service = 'Услуга ' + token
  const addItem = async (name, amount) => {
    await button('Добавить позицию').click()
    await input('title').fill(name)
    await input('medicalCode').fill('B01.008.003')
    await input('amount').fill(amount)
    await assign()
    if (name === title) await upload('Фото позиции')
    const row = await save()
    await publish()
    return row
  }
  const tariff = await addItem(title, '1234,56')
  assert.equal(tariff.options[0].amount, 123456)
  await category('services')
  await button('Добавить услугу').click()
  await field('Название').fill(service)
  await admin.getByLabel(/^Категория/).selectOption({ label: token })
  const codeField = field('Медицинский код')
  await codeField.fill('B01.008.003')
  await fold('Фотографии')
  await upload('Фото на странице услуги')
  await upload('Фото для карточки')
  await fold('Характеристики')
  await button('Добавить характеристику').click()
  await field('Название характеристики 1').fill('Сезон')
  await field('Значение характеристики 1').fill('Лето')
  assert.match(await field('Предпросмотр характеристик').innerText(), /Лето/)
  await fold('Прайс')
  await assign()
  await field('Найти позицию прайса').fill(token)
  await admin.getByRole('button', { name: new RegExp('Добавить ' + title) }).click()
  await admin.getByText('Итоговый прайс услуги · 1', { exact: true }).waitFor()
  await fold('Аппараты')
  const machine = input('equipment').first()
  await machine.check()
  const equipmentId = await machine.inputValue()
  await fold('Специалисты')
  const specialist = input('people').first()
  const specialistId = await specialist.count() ? await specialist.inputValue() : null
  if (specialistId) await specialist.check()
  await fold('Где показывать услугу')
  for (const key of ['home', 'catalogue']) {
    await input(key).check()
    await input(key + 'Position').fill('0')
  }
  assert.equal(await admin.evaluate(() => document.documentElement.scrollWidth > innerWidth), false)
  await input('menu').check()
  await input('menuPosition').fill('32')
  const item = await save()
  assert.equal(item.menuPosition, 32)
  assert.deepEqual(item.equipmentIds, [equipmentId])
  assert.deepEqual(item.specialistIds, specialistId ? [specialistId] : [])
  assert.deepEqual(item.priceCategoryIds, [priceCategory])
  assert.deepEqual(item.priceItemIds, [tariff.id])
  await admin.getByText('Сохранённый порядок').first().click()
  await admin.getByText('0 · ' + service, { exact: true }).first().waitFor()
  await publish()
  const data = async path => (await fetch(origin + '/api/v1/' + path)).json()
  const showcase = await data('showcases')
  for (const key of ['home', 'catalogue']) {
    assert(showcase[key].some(s => s.id === item.id))
    assert(!showcase[key].some(s => s.id === tariff.id))
  }
  const path = '/services/' + item.slug
  const menuItem = async () => (await data('showcases')).menu.find(s => s.id === item.id)
  assert.deepEqual((await menuItem()).menuCategories, [{ id: priceCategory, title: token }])
  await admin.getByText(service, { exact: true }).click()
  await fold('Где показывать услугу')
  await input('menuPosition').fill('7')
  await fold('Прайс')
  await input('menuCategory').uncheck()
  await save()
  const changed = await menuItem()
  assert.equal(changed.menuPosition, 7)
  assert.deepEqual(changed.menuCategories, [])
  assert.equal(changed.amount, 123456)
  assert.equal((await data('services/' + item.slug + '/prices')).items[0].id, tariff.id)
  await input('menu').uncheck()
  await save()
  assert.equal(await menuItem(), undefined)
  for (const key of ['home', 'catalogue']) assert((await data('showcases'))[key].some(s => s.id === item.id))
  await button('← Назад').click()
  const cost = site.locator('.procedure-hero .detail-hero-actions p')
  const check = async (amount, code) => {
    for (const page of ['/services', '/prices']) {
      await site.goto(origin + page)
      await site.getByRole('button', { name: token, exact: true }).click()
      const row = site.locator('.price-table li').filter({ hasText: title })
      await row.getByText(title, { exact: true }).click()
      assert.equal(site.url(), origin + page)
      assert.match(await row.innerText(), amount)
      assert.deepEqual(await row.locator('.price-table-label small').allTextContents(), ['B01.008.003'])
      assert.equal(await row.locator('a,button').count(), 1)
      assert.equal(await row.locator('a').getAttribute('href'), 'https://клиника.богиня73.рф/book')
      await row.locator('img').evaluate(img => img.decode())
    }
    await site.goto(origin + path)
    assert.match(await cost.innerText(), amount)
    const hero = site.locator('.procedure-hero')
    assert.deepEqual(await hero.locator('p.opacity-60').allTextContents(), code ? [code] : [])
    assert.equal(await hero.locator('.procedure-characteristics dd').textContent(), 'Лето')
    const photo = hero.locator('.procedure-photo > img')
    assert.ok((await photo.getAttribute('src')).includes(item.heroImageId))
    await photo.evaluate(img => img.decode())
  }
  await check(/1\s234,56/, 'B01.008.003')
  const findItem = async name => {
    await field('Поиск по прайсу').fill(token)
    await admin.getByText(name, { exact: true }).click()
  }
  const hardware = (await data('equipment')).items.find(row => row.id === equipmentId)
  assert(hardware.services.some(row => row.id === item.id))
  await site.locator('[aria-label="Аппараты для услуги"] a[href="/equipment/' + hardware.slug + '"]').first().waitFor()
  if (specialistId) await site.locator('#specialists a[href="/specialists/' + specialistId + '"]').first().waitFor()
  await section('prices')
  await findItem(title)
  await admin.getByText(service, { exact: true }).waitFor()
  const source = field('Миниатюра на сайте')
  await source.getByText('Собственная фотография').waitFor()
  await button('Убрать фото').click()
  await source.getByText('Фотография категории').waitFor()
  await input('oldAmount').fill('1')
  await admin.getByText('Проверьте указанные цены.').waitFor()
  await input('oldAmount').fill('')
  await input('amount').fill('2100')
  await save()
  await check(/2\s100/, 'B01.008.003')
  const effective = site.locator('[data-price-id="' + tariff.id + '"] .price-row > img')
  assert.equal(await effective.getAttribute('data-photo-source'), 'Фотография категории')
  await section('services')
  for (const [before, after] of [['B01.008.003', 'А11.01.014'], ['А11.01.014', '']]) {
    await admin.getByText(service, { exact: true }).click()
    assert.equal(await codeField.inputValue(), before)
    await codeField.fill(after)
    assert.equal((await save()).medicalCode, after)
    await button('← Назад').click()
    await check(/2\s100/, after)
  }
  await section('prices')
  const second = await addItem('Новое ' + token, '600')
  assert.equal((await fetch(origin + '/api/v1/services/' + second.id)).status, 404)
  await site.goto(origin + path)
  assert.match(await cost.innerText(), /от\s+600/i)
  await site.locator('.price-table').getByText(second.title, { exact: true }).waitFor()
  await section('services')
  await admin.getByText(service, { exact: true }).click()
  await fold('Прайс')
  await input('showPrice').uncheck()
  await fold('Аппараты')
  await machine.uncheck()
  if (specialistId) {
    await fold('Специалисты')
    await specialist.uncheck()
  }
  await save()
  await site.goto(origin + path)
  await site.locator('.price-table').getByText(second.title, { exact: true }).waitFor()
  assert.equal(await cost.count(), 0)
  const remove = async () => {
    await fold('Другие действия')
    await button('Снять с публикации').click()
    await admin.getByRole('dialog').getByRole('button', { name: 'Снять с публикации' }).click()
    await button('Опубликовать').waitFor()
    await button('Удалить').click()
    await admin.getByRole('dialog').getByRole('button', { name: 'Удалить' }).click()
    await button('Удалить').waitFor({ state: 'hidden' })
  }
  await remove()
  assert.equal((await fetch(origin + '/api/v1/services/' + item.slug)).status, 404)
  await button('Категории').click()
  await admin.getByRole('button', { name: token + ' Опубликовано' }).click()
  await remove()
  await section('prices')
  await findItem(title)
  await source.getByText('Фотография категории').waitFor()
  await button('← Назад').click()
  await button('Категории').click()
  await admin.getByRole('button', { name: new RegExp(token + ' Опубликовано') }).click()
  const previous = await admin.locator('img[alt="Фото категории"]').getAttribute('src')
  assert.ok(previous)
  await upload('Фото категории', 'blue')
  const replacement = await save()
  await site.goto(origin + '/prices')
  await site.getByRole('button', { name: token, exact: true }).click()
  assert.ok((await effective.getAttribute('src')).includes(replacement.imageId))
  await effective.evaluate(img => img.decode())
  await button('Убрать фото').click()
  assert.equal((await save()).imageId, null)
  await site.reload()
  await site.getByRole('button', { name: token, exact: true }).click()
  await site.locator('[data-price-id="' + tariff.id + '"] .price-table-label:first-child').waitFor()
  assert.equal(await effective.count(), 0)
  await section('prices')
  for (const name of [title, second.title]) {
    await findItem(name)
    await remove()
  }
  await button('Категории').click()
  await admin.getByRole('button', { name: new RegExp(token + ' Опубликовано') }).click()
  await remove()
  assert.deepEqual(errors, [])
})
