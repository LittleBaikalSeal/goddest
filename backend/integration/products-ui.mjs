import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import test from 'node:test'
import { chromium } from 'playwright'
import sharp from 'sharp'
import { auth, media, origin } from './admin-http.mjs'

test('Products editor and public showcase share publication, order, links, price and photo', async t => {
  const browser = await chromium.launch({ executablePath: process.env.REVIEWS_CHROMIUM_PATH })
  t.after(() => browser.close())
  const admin = await browser.newPage({ viewport: { width: 390, height: 844 } })
  const site = await browser.newPage({ viewport: { width: 390, height: 844 } })
  for (const page of [admin, site]) {
    page.setDefaultTimeout(7000)
    await page.route(/^https:/, route => route.abort())
  }
  await admin.addInitScript(initData => {
    window.Telegram = { WebApp: { initData, colorScheme: 'light', ready() {}, expand() {}, onEvent() {}, offEvent() {},
      BackButton: { show() {}, hide() {}, onClick() {}, offClick() {} } } }
  }, auth(1).slice(4))
  const button = name => admin.getByRole('button', { name, exact: true })
  const rows = admin.locator('article')
  const id = randomUUID().slice(0, 6)
  const book = 'Каталог ' + id
  const title = 'Товар ' + id
  const url = 'https://example.invalid/' + id
  const field = name => admin.locator('[name="' + name + '"]')
  const image = async background => ({
    name: 'product.png', mimeType: 'image/png',
    buffer: await sharp({ create: { width: 100, height: 240, channels: 4, background } }).png().toBuffer(),
  })
  const publicRows = async () => (await (await fetch(origin + '/api/v1/products')).json()).items
  const ids = []
  t.after(() => media.pool.query('DELETE FROM products WHERE id=ANY($1::uuid[])', [ids]))
  await admin.goto(origin + '/admin/')
  await admin.locator('#products').click()
  for (const name of [book, title]) {
    await button('Добавить товар').click()
    await field('title').fill(name)
    await admin.getByLabel('Фотография товара').setInputFiles(await image('red'))
    await admin.locator('img[alt="Фотография товара"]').evaluate(img => img.decode())
    const created = admin.waitForResponse(r => r.url().endsWith('/products') && r.status() === 201)
    await button('Сохранить').click()
    ids.push((await (await created).json()).id)
    assert.ok(!(await publicRows()).some(row => row.title === name))
    await button('Опубликовать').click()
    await admin.getByText('Опубликовано', { exact: true }).waitFor()
    await button('← Назад').click()
  }
  const original = (await publicRows()).find(row => row.title === title)
  await button(title + ' выше').click()
  await rows.first().filter({ hasText: title }).waitFor()
  const edit = () => rows.first().getByRole('button', { name: 'Редактировать' }).click()
  await edit()
  await field('amount').fill('124,50')
  await field('url').fill(url)
  await admin.getByLabel('Фотография товара').setInputFiles(await image('blue'))
  await button('Сохранить').click()
  await admin.getByText('Опубликовано', { exact: true }).waitFor()
  await button('← Назад').click()
  await edit()
  assert.equal(await field('amount').inputValue(), '124,50')
  assert.equal(await field('url').inputValue(), url)
  const [first] = await publicRows()
  assert.equal(first.title, title)
  assert.equal(first.amount, 12450)
  assert.notEqual(first.image, original.image)
  assert.equal((await fetch(origin + original.image)).status, 404)
  await site.goto(origin + '/about')
  await site.locator('.about-shop[href="' + url + '"]').waitFor()
  const photo = site.locator('.about-product[aria-hidden=false] img')
  await photo.scrollIntoViewIfNeeded()
  await photo.evaluate(img => img.decode())
  assert.equal(await photo.getAttribute('src'), first.image)
  await site.setViewportSize({ width: 1440, height: 960 })
  await site.locator('.about-care-price a[href="' + url + '"]').waitFor()
  await admin.locator('summary').filter({ hasText: 'Другие действия' }).click()
  await button('Снять с публикации').click()
  await admin.getByRole('dialog').getByRole('button', { name: 'Снять с публикации' }).click()
  await button('Опубликовать').waitFor()
  assert.equal((await fetch(origin + first.image)).status, 404)
  await site.reload()
  await site.locator('.about-care-product').first().waitFor()
  assert.equal(await site.locator('.about-care-product[alt="' + title + '"]').count(), 0)
})
