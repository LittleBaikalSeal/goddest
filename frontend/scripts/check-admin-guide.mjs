// Local, read-only browser acceptance. The Telegram bridge stays in Chromium.
import assert from 'node:assert/strict'
import { readdir, readFile } from 'node:fs/promises'
import { chromium } from 'playwright'

const baseURL = 'http://127.0.0.1:5173'
const pages = new URL('../src/features/admin/help/pages/', import.meta.url)
const files = (await readdir(pages)).filter(name => name.endsWith('.md'))
for (const file of files) {
  const text = await readFile(new URL(file, pages), 'utf8')
  for (const [, target] of text.matchAll(/\]\(([^)]+)\)/g)) assert(files.includes(target), file + ' → ' + target)
  assert(!/\b(API|UUID|PostgreSQL|MinIO|Docker)\b/i.test(text))
}

const browser = await chromium.launch()
const errors = []
const shots = process.env.GUIDE_SHOTS

async function check(width) {
  const mobile = width < 600
  const page = await browser.newPage({ baseURL, viewport: { width, height: mobile ? 780 : 880 }, isMobile: mobile, hasTouch: mobile })
  page.setDefaultTimeout(7500)
  page.on('pageerror', e => errors.push(e.message))
  const guide = page.locator('.admin-guide')
  const heading = guide.locator('h1')
  const body = guide.locator('.admin-guide-body')
  const button = name => page.getByRole('button', { name, exact: true })
  const back = () => page.evaluate(() => window.testBack())
  const close = async () => {
    await button('Закрыть инструкцию').click()
    await guide.waitFor({ state: 'detached' })
  }
  const shot = async name => {
    if (shots) await page.screenshot({path: shots + '/guide-' + width + '-' + name + '.png'})
  }
  let loaded = false
  page.on('request', req => { if (/GuidePage|help\/pages\//.test(req.url())) loaded = true })
  await page.route('**/*', route => {
    const req = route.request()
    const { origin, pathname } = new URL(req.url())
    if (origin === 'https://telegram.org') return route.fulfill({ contentType: 'application/javascript', body: `
      window.Telegram = { WebApp: { initData:'fixture',colorScheme:'${width === 320 ? 'dark' : 'light'}',
        onEvent(){},offEvent(){},ready(){},expand(){},
        BackButton:{ show(){},hide(){},onClick(fn){window.testBack=fn},offClick(){delete window.testBack} }
      }}` })
    if (origin !== baseURL) return route.abort()
    // Price selection is a read-only calculation, even though its input uses a POST body.
    const preview = req.method() === 'POST' && pathname === '/api/admin/v1/prices/preview'
    if (req.method() !== 'GET' && !preview) {
      errors.push('Unexpected request ' + req.method() + ' ' + pathname)
      return route.abort()
    }
    if (pathname.startsWith('/api/admin/')) return route.continue({ headers: { ...req.headers(), authorization: 'Dev' } })
    return route.continue()
  })
  const fit = async name => {
    const extra = await page.evaluate(() => [document.documentElement, ...document.querySelectorAll('.admin-guide, .admin-guide-body')]
      .map(e => e.scrollWidth - e.clientWidth))
    assert(Math.max(...extra) <= 1, name + ' overflow ' + extra)
  }
  await page.goto('/admin/')
  await page.locator('#index').waitFor()
  await page.evaluate(() => document.fonts.ready)
  assert(!loaded)
  const ids = await page.locator('nav li button:not(#index)').evaluateAll(rows => rows.map(e => [e.id, e.querySelector('span span').textContent]))
  assert.equal(ids.length,11)
  await page.locator('#index').click()
  const search = guide.getByRole('searchbox')
  await search.waitFor()
  assert(loaded)
  const topics = guide.locator('nav button')
  assert.equal(await topics.count(),files.length)
  await shot('contents')
  await search.fill('ПОДТВЕРДИТЬ заявку')
  await topics.first().waitFor()
  await search.fill('Pacer One')
  await topics.first().click()
  await guide.locator('details[open]').getByText(/Pacer One/).first().waitFor()
  await shot('chapter')
  await guide.locator('details[open] .admin-guide-link').first().click()
  assert.equal(await heading.innerText(),'Прайс')
  await back()
  await heading.getByText('Как устроен сайт').waitFor()
  await back()
  assert.equal(await search.inputValue(),'Pacer One')
  await search.fill('zzzzzzz')
  await guide.getByText(/Попробуйте другое/).waitFor()
  await search.fill('Прозрачность')
  await topics.first().click()
  await guide.locator('details[open]').getByText(/Прозрачность/).first().waitFor()
  assert(await body.evaluate(el => el.scrollTop > 0))
  await back()
  await search.clear()
  for (let i=0; i<files.length; i++) {
    await topics.nth(i).click()
    const name = await heading.innerText()
    await guide.locator('details').evaluateAll(nodes => nodes.forEach(node => { node.open = true }))
    await fit(name)
    await back()
    await search.waitFor()
  }
  await back()
  await guide.waitFor({state:'detached'})
  console.log(width,'contents, search, links, all chapters OK')
  const create = {
    reviews:'Добавить отзыв', works:'Добавить работу', specialists:'Добавить специалиста',
    services:'Добавить услугу', prices:'Добавить позицию', products:'Добавить товар',
    articles:'Добавить публикацию', promotions:'Добавить акцию',
    loyalty:'Редактировать программу', contacts:'Добавить контакт',
  }
  for (const [id,title] of ids) {
    await page.locator('#'+id).click()
    const help = page.locator('.admin-panel .admin-help-button').first()
    await help.waitFor()
    const action = id === 'equipment' ? page.locator('.admin-panel button.text-left').first() : button(create[id])
    await action.waitFor()
    await fit(id)
    await help.click()
    await guide.locator('details[open]').waitFor()
    assert.equal(await heading.textContent(),title)
    await back()
    await guide.waitFor({state:'detached'})
    await action.click()
    await page.locator('.admin-panel form').first().waitFor()
    if (id === 'services') {
      await page.locator('summary').filter({hasText:/^Прайс$/}).click()
      await page.getByText('Позиции без повторов · 0').waitFor()
    }
    await help.click()
    assert.equal(await heading.innerText(),title)
    await close()
    await page.locator('.admin-panel form').first().waitFor()
    await back()
    await action.waitFor()
    await back()
    await page.locator('#index').waitFor()
  }
  console.log(width,'all sections and editors OK')
  const context = page.locator('.admin-panel .admin-help-button').first()
  for (const [id, title] of [['services','Категории услуг'],['prices','Категории прайса']]) {
    await page.locator('#'+id).click()
    await button('Категории').click()
    await context.click()
    assert.equal(await heading.innerText(),title)
    await close()
    await button('Добавить категорию').click()
    const field = page.locator('input[name=title]')
    await field.fill('Проверка формы')
    await context.click()
    assert.equal(await heading.innerText(),title)
    await page.keyboard.press('Escape')
    await guide.waitFor({state:'detached'})
    assert.equal(await field.inputValue(),'Проверка формы')
    await back()
    await button('Выйти без сохранения').click()
    await button('Добавить категорию').waitFor()
    await back()
    await button('Категории').waitFor()
    await back()
    await page.locator('#index').waitFor()
  }
  await page.locator('#prices').click()
  const filter = page.getByLabel('Категория прайса')
  const query = page.getByPlaceholder('Название, код или цена')
  await filter.selectOption({index:1})
  const category = await filter.inputValue()
  await query.fill('SPA')
  await context.click()
  await close()
  assert.equal(await query.inputValue(),'SPA')
  assert.equal(await filter.inputValue(),category)
  await button('Добавить позицию').click()
  const title = page.locator('input[name=title]')
  await title.fill('Проверка без сохранения')
  await page.locator('select[name=priceKind]').selectOption('alternatives')
  const money = page.locator('input[name=amount]')
  await money.last().fill('4200')
  await context.scrollIntoViewIfNeeded()
  await context.focus()
  if (!mobile) {
    await context.hover()
    const style = () => context.evaluate(el => getComputedStyle(el).backgroundColor)
    const hovered = await style()
    await page.mouse.down()
    assert.notEqual(await style(),hovered)
    await page.mouse.move(0,0)
    await page.mouse.up()
    await page.keyboard.press('Tab')
    await page.keyboard.press('Shift+Tab')
    assert(await context.evaluate(el => el.matches(':focus-visible') && parseFloat(getComputedStyle(el).outlineWidth)>0))
  }
  await shot('editor')
  const top = await page.evaluate(() => window.scrollY)
  await context.press('Enter')
  await guide.locator('details[open]').waitFor()
  await body.evaluate(el => { el.scrollTop = el.scrollHeight })
  await back()
  await guide.waitFor({state:'detached'})
  assert.equal(await title.inputValue(),'Проверка без сохранения')
  assert.equal(await money.last().inputValue(),'4200')
  assert.equal(await page.evaluate(() => window.scrollY),top)
  assert(await context.evaluate(el => el === document.activeElement))
  const photo = await page.evaluate(() => {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 256
    return canvas.toDataURL().split(',')[1]
  })
  await page.locator('input[type=file]').first().setInputFiles({ name:'check.png', mimeType:'image/png', buffer:Buffer.from(photo,'base64') })
  const modal = page.locator('.admin-dialog[open]')
  const slider = modal.locator('input[type=range]')
  await slider.press('ArrowRight')
  const scale = await slider.inputValue()
  await modal.locator('.admin-help-button').click()
  assert.equal(await heading.innerText(),'Фотографии и видео')
  await back()
  await guide.waitFor({state:'detached'})
  assert.equal(await slider.inputValue(),scale)
  await button('Отмена').click()
  await back()
  await button('Выйти без сохранения').click()
  await page.getByPlaceholder('Название, код или цена').waitFor()
  await back()
  console.log(width,'categories, filters, dirty form, scroll, focus and crop OK')

  await page.close()
}
try {
  for (const width of [390, 320, 1440]) await check(width)
  assert.deepEqual(errors,[])
} finally { await browser.close() }
