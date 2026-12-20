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
      (r) => ['POST', 'PUT'].includes(r.request().method()) && r.url().includes('/api/admin/v1/'),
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
  await admin.goto(origin + '/admin/')
  await admin.locator('#services').click()
  await button('Категории').click()
  await button('Добавить категорию').click()
  await field('Название').fill(token)
  await save()
  await publish()
  await button('← Назад').click()
  await button('Добавить услугу').click()
  await field('Название').fill('Услуга ' + token)
  await admin.getByLabel('Категория').selectOption({ label: token })
  const codeField = field('Медицинский код')
  await codeField.fill('B01.008.003')
  await fold('Фотографии')
  await field('Фото на странице услуги').setInputFiles({
    name: 'portrait.png',
    mimeType: 'image/png',
    buffer: await sharp({ create: { width: 160, height: 120, channels: 3, background: 'green' } })
      .png()
      .toBuffer(),
  })
  const editor = admin.getByRole('dialog', { name: 'Предпросмотр фото' })
  await editor.getByRole('button', { name: 'Телефон', exact: true }).click()
  await editor.getByRole('slider').fill('125')
  await editor.getByRole('button', { name: 'Применить', exact: true }).click()
  const thumbnail = admin.locator('img[alt="Фото на странице услуги"]')
  await thumbnail.evaluate(img => img.decode())
  assert.deepEqual(await thumbnail.evaluate(img => [img.naturalWidth, img.naturalHeight]), [128, 96])
  await fold('Стоимость')
  await field('Цена, ₽').fill('1234,56')
  const item = await save()
  assert.equal(item.amount, 123456)
  await publish()
  const check = async (amount, code) => {
    for (const path of ['/services', '/prices']) {
      await site.goto(origin + path)
      await site.getByRole('button', { name: token, exact: true }).click()
      await site.locator('.price-table').getByText('Услуга ' + token, { exact: true }).waitFor()
      assert.match(await site.locator('.price-table').innerText(), amount)
      const row = site.locator('.price-table li').filter({ hasText: token })
      assert.deepEqual(await row.locator('.price-table-label small').allTextContents(), code ? [code] : [])
    }
    await site.locator('.price-table').getByText('Услуга ' + token, { exact: true }).click()
    await site.waitForURL('**/services/' + item.slug)
    await site.locator('.consultation-hero').waitFor()
    assert.match(await site.locator('.consultation-price').innerText(), amount)
    assert.deepEqual(await site.locator('.consultation-code').allTextContents(), code ? [code] : [])
    // The uploaded solid green photo has no transparent background.
    const photo = site.locator('.service-hero-photo img')
    await photo.waitFor()
    assert.ok((await photo.getAttribute('src')).includes(item.heroImageId))
    await site.locator('.consultation-portraits img').evaluateAll((images) => Promise.all(images.map((el) => el.decode())))
  }
  await check(/1\s234,56/, 'B01.008.003')
  await button('Изменить цену Услуга ' + token).click()
  await field('Цена, ₽').fill('2100')
  await save()
  await check(/2\s100/, 'B01.008.003')
  for (const [before, after] of [['B01.008.003', 'А11.01.014'], ['А11.01.014', '']]) {
    await admin.getByText('Услуга ' + token, { exact: true }).click()
    assert.equal(await codeField.inputValue(), before)
    await codeField.fill(after)
    assert.equal((await save()).medicalCode, after)
    await button('← Назад').click()
    await check(/2\s100/, after)
  }
  const remove = async () => {
    await fold('Другие действия')
    await button('Снять с публикации').click()
    await admin.getByRole('dialog').getByRole('button', { name: 'Снять с публикации' }).click()
    await button('Опубликовать').waitFor()
    await button('Удалить').click()
    await admin.getByRole('dialog').getByRole('button', { name: 'Удалить' }).click()
    await button('Удалить').waitFor({ state: 'hidden' })
  }
  await admin.getByText('Услуга ' + token, { exact: true }).click()
  await remove()
  assert.equal((await fetch(origin + '/api/v1/services/' + item.slug)).status, 404)
  await button('Категории').click()
  await admin.getByRole('button', { name: token + ' Опубликовано' }).click()
  await remove()
  assert.deepEqual(errors, [])
})
