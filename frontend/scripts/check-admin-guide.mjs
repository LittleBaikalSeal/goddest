// Local, read-only browser acceptance. The Telegram bridge and media uploads stay in Chromium.
import assert from 'node:assert/strict'
import { readdir, readFile } from 'node:fs/promises'
import { chromium } from 'playwright'

const baseURL = process.env.GUIDE_URL || 'http://127.0.0.1:5173'
assert.match(baseURL, /^http:\/\/127\.0\.0\.1:\d+$/)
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
  let phase
  let finish
  let photo
  let workUploads = 0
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
    if (/^\/api\/admin\/v1\/media\/guide-(work-\d+\/work-preview|diploma\/image)$/.test(pathname)) {
      return route.fulfill({ contentType:'image/png', body:photo })
    }
    if (pathname === '/api/admin/v1/media' && req.method() === 'POST') {
      const purpose = new URL(req.url()).searchParams.get('purpose')
      if (purpose === 'card') return route.fulfill({ status:201, json:{ assetId:'guide-diploma', state:'ready' } })
      if (purpose === 'work') {
        return route.fulfill({ status:201, json:{ assetId:'guide-work-'+(++workUploads), state:'ready', preview:{width:256,height:256} } })
      }
      return new Promise(resolve => {
        finish = () => {
          phase = 'queued'
          resolve(route.fulfill({ status: 202, json: { state: 'processing', assetId: 'fixture' } }))
        }
      })
    }
    // Price selection is a read-only calculation, even though its input uses a POST body.
    const preview = req.method() === 'POST' && pathname === '/api/admin/v1/prices/preview'
    if (req.method() !== 'GET' && !preview) {
      errors.push('Unexpected request ' + req.method() + ' ' + pathname)
      return route.abort()
    }
    if (pathname.endsWith('/video-jobs')) return route.fulfill({ json: { items: phase ? [{ assetId:'fixture', phase, createdAt: new Date().toISOString() }] : [] } })
    if (pathname.startsWith('/api/admin/')) return route.continue({ headers: { ...req.headers(), authorization: 'Dev' } })
    return route.continue()
  })
  const fit = async name => {
    const extra = await page.evaluate(() => [document.documentElement, ...document.querySelectorAll('.admin-guide, .admin-guide-body')]
      .map(e => e.scrollWidth - e.clientWidth))
    assert(Math.max(...extra) <= 1, name + ' overflow ' + extra)
    const clipped = await page.locator('button, summary, label, label > span, [role=alert]').evaluateAll(nodes =>
      nodes.filter(node => node.clientWidth && node.scrollWidth > node.clientWidth + 1 && !node.closest('[inert]'))
        .map(node => node.textContent.trim().slice(0,60)))
    assert.deepEqual(clipped,[], width + ' ' + name + ' clipped: ' + clipped.join(', '))
  }
  await page.goto('/admin/')
  await page.locator('#index').waitFor()
  await page.evaluate(() => document.fonts.ready)
  assert(!loaded)
  await fit('menu')
  const ids = await page.locator('nav li button:not(#index)').evaluateAll(rows => rows.map(e => [e.id, e.querySelector('span span').textContent]))
  assert.equal(ids.length,11)
  await page.locator('#index').click()
  const search = guide.getByRole('searchbox')
  await search.waitFor()
  assert(loaded)
  const topics = guide.locator('nav button')
  const visible = files.filter(name => name !== 'history.md')
  assert.equal(await guide.getByText('История действий', { exact: true }).count(),0)
  assert.equal(await topics.count(),visible.length)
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
  for (const [term, chapter] of [
    ['Где показывать услугу','Услуги'], ['Итоговый прайс услуги','Услуги'],
    ['Оформление слайда каталога','Услуги'], ['Специалисты позиции','Прайс'], ['Основная категория','Категории прайса'],
    ['Фото позиции','Прайс'], ['Фото категории','Категории прайса'],
    ['Добавить филиал','Контакты'], ['Смещение по горизонтали','Работы'], ['Смещение по вертикали','Работы'],
    ['Приглашение друзей','Программа лояльности'], ['Источник отзыва','Отзывы'],
  ]) {
    await search.fill(term)
    await topics.filter({has:page.getByText(chapter,{exact:true})}).first().click()
    await guide.locator('details[open]').filter({hasText:term}).first().waitFor()
    await back()
  }
  await search.clear()
  for (let i=0; i<visible.length; i++) {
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
    loyalty:'Редактировать программу', contacts:'Добавить филиал',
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
      await page.getByText('Итоговый прайс услуги · 0').waitFor()
      await page.getByText('Где показывать услугу',{exact:true}).waitFor()
    }
    if (id === 'reviews') await page.getByRole('combobox',{name:'Источник отзыва',exact:true}).waitFor()
    if (id === 'loyalty') await page.getByText('Приглашение друзей',{exact:true}).waitFor()
    if (id === 'contacts') await page.getByText('Новый филиал',{exact:true}).waitFor()
    await page.locator('form details').evaluateAll(nodes => nodes.forEach(node => { node.open = true }))
    await fit(id+' editor')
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
  {
    await page.locator('#services').click()
    await button('Добавить услугу').waitFor()
    assert.equal(await button('Категории').count(),0)
    await button('Добавить услугу').click()
    await page.getByText('Где показывать услугу',{exact:true}).click()
    await page.getByText('Оформление слайда каталога',{exact:true}).click()
    const field = page.locator('input[name=catalogueTitle]')
    await field.fill('Проверка слайда')
    await context.click()
    assert.equal(await heading.innerText(),'Услуги')
    await close()
    assert.equal(await field.inputValue(),'Проверка слайда')
    await back()
    await button('Выйти без сохранения').click()
    await button('Добавить услугу').waitFor()
    await back()
    await page.locator('#index').waitFor()
  }
  {
    const id = 'prices', title = 'Категории прайса'
    await page.locator('#'+id).click()
    await button('Категории').click()
    await context.click()
    assert.equal(await heading.innerText(),title)
    await close()
    await button('Добавить категорию').click()
    const field = page.locator('input[name=title]')
    await field.fill('Проверка формы')
    await page.getByRole('combobox',{name:'Основная категория',exact:true}).waitFor()
    await fit(title)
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
  photo = Buffer.from(await page.evaluate(() => {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 256
    return canvas.toDataURL().split(',')[1]
  }),'base64')
  const file = { name:'check.png', mimeType:'image/png', buffer:photo }
  await page.locator('input[type=file]').first().setInputFiles(file)
  const modal = page.locator('.admin-dialog[open]')
  const slider = modal.locator('input[type=range]')
  await slider.press('ArrowRight')
  await button('Вернуть исходный кадр').waitFor()
  await fit('crop')
  const scale = await slider.inputValue()
  await modal.locator('.admin-help-button').click()
  assert.equal(await heading.innerText(),'Фотографии и видео')
  await back()
  await guide.waitFor({state:'detached'})
  assert.equal(await slider.inputValue(),scale)
  await button('Отмена').click()
  await page.locator('select[name=priceKind]').selectOption('range')
  await money.first().fill('4200')
  await page.locator('input[name=amountMax]').fill('4100')
  await button('Сохранить').click()
  await page.getByRole('alert').filter({hasText:'В поле «Максимум, ₽» укажите сумму больше, чем в поле «Минимум, ₽».'}).waitFor()
  await fit('price warning')
  await back()
  await button('Выйти без сохранения').click()
  await page.getByPlaceholder('Название, код или цена').waitFor()
  await back()
  console.log(width,'categories, filters, dirty form, scroll, focus and crop OK')

  await page.locator('#contacts').click()
  await button('Добавить филиал').click()
  await page.getByText('Карта, график и проезд',{exact:true}).click()
  for (const [label, value] of [['Адрес','Филиал'],['Ссылка на карту','https://example.org/'],['Номер телефона','79001234567'],['Широта','54']]) {
    await page.getByLabel(label,{exact:true}).fill(value)
  }
  await button('Сохранить').click()
  await page.getByText('Укажите широту и долготу или оставьте оба поля пустыми.').waitFor()
  await fit('branch warning')
  await back()
  await button('Выйти без сохранения').click()
  await button('Добавить филиал').waitFor()
  await back()

  const review = { author:'Анна', date:'2026-01-01', text:'Спасибо!', rating:5, status:'published',
    branch:'', branchId:null, revision:'1', photos:[], serviceIds:[], specialistIds:[] }
  await page.route('**/api/admin/v1/reviews', route => {
    if (route.request().method() !== 'GET') return route.fallback()
    return route.fulfill({json:{items:[
      {...review,id:'external',sourceId:'external',source:'yandex'},
      {...review,id:'clinic',sourceId:'manual',source:'manual',fromClinicSite:true},
    ]}})
  })
  await page.locator('#reviews').click()
  await page.getByText('Опубликован · Получен с площадки · Яндекс',{exact:true}).waitFor()
  await page.getByText('Опубликован · Сайт клиники',{exact:true}).waitFor()
  await button('Удалить').first().click()
  await page.getByText('Удалить отзыв вместе с фото и видео?',{exact:true}).waitFor()
  await fit('review warning')
  await button('Отмена').click()
  await button('Услуги и специалисты').click()
  await button('Сохранить').waitFor()
  await fit('external review')
  await back()
  await button('Услуги и специалисты').waitFor()
  await back()

  await page.locator('#works').click()
  await button('Добавить работу').click()
  for (const side of ['До','После']) {
    await page.getByLabel('Фото «'+side+'»',{exact:true}).setInputFiles(file)
    await button('Убрать фото «'+side+'»').waitFor()
  }
  const horizontal = page.getByRole('slider',{name:/Смещение по горизонтали/})
  const vertical = page.getByRole('slider',{name:/Смещение по вертикали/})
  await horizontal.evaluate(el => el.scrollIntoView({block:'center'}))
  const x = await horizontal.boundingBox()
  const y = await vertical.boundingBox()
  assert(x.x + x.width <= y.x)
  await shot('work')
  await fit('work alignment')
  const workScale = page.getByRole('slider',{name:'Масштаб'})
  const rotation = page.getByRole('slider',{name:'Поворот'})
  assert(await horizontal.isDisabled())
  assert(await vertical.isEnabled())
  await page.getByText('Чтобы сдвинуть фото по горизонтали, увеличьте масштаб.').waitFor()
  await page.locator('input[aria-describedby=work-title-hint]').fill('Проверка кадра')
  const validCrop = () => workScale.evaluate(input => input.form.checkValidity())
  assert(await validCrop())
  const trackTop = () => workScale.evaluate(el => el.getBoundingClientRect().top + scrollY)
  const initialTop = await trackTop()
  // Fractional lower bounds once left the native range value just below min.
  await rotation.fill('3')
  assert(await validCrop())
  await rotation.fill('10')
  await workScale.press('ArrowRight')
  await horizontal.press('Home')
  assert(await validCrop())
  await workScale.fill('2.1205')
  assert.equal(await trackTop(),initialTop)
  await button('Сбросить «До»').click()
  await workScale.press('ArrowRight')
  await horizontal.press('ArrowLeft')
  await vertical.press('ArrowDown')
  assert(Math.abs(Number(await horizontal.inputValue()) + .005) < 1e-8)
  assert(Math.abs(Number(await vertical.inputValue()) + .005) < 1e-8)
  await rotation.press('ArrowRight')
  await workScale.press('ArrowRight')
  await horizontal.press('End')
  const offset = Number(await horizontal.inputValue())
  assert(offset > 0)
  for (const control of [horizontal, vertical, workScale, rotation]) {
    assert.equal(await control.getAttribute('step'), 'any')
    assert(await control.evaluate(input => input.validity.valid))
  }
  await context.click()
  await guide.waitFor()
  await close()
  assert.equal(Number(await horizontal.inputValue()), offset)
  await button('Редактировать «После»').click()
  assert(await horizontal.isDisabled())
  await button('Редактировать «До»').click()
  assert.equal(Number(await horizontal.inputValue()), offset)
  await back()
  await button('Выйти без сохранения').click()
  await button('Добавить работу').waitFor()
  await back()

  await page.locator('#specialists').click()
  await button('Добавить специалиста').click()
  await page.getByLabel('Дипломы',{exact:true}).setInputFiles(file)
  await button('Убрать диплом').waitFor()
  await fit('diploma')
  await page.getByLabel('Врач',{exact:true}).check()
  await button('Загрузить с устройства').click()
  await page.locator('input[accept^="video"]').setInputFiles({ name:'check.mp4', mimeType:'video/mp4', buffer:Buffer.alloc(64) })
  await modal.locator('.admin-help-button').click()
  assert.equal(await heading.innerText(),'Фотографии и видео')
  await back()
  await guide.waitFor({state:'detached'})
  await modal.locator('progress').waitFor()
  await modal.locator('.admin-help-button').click()
  await guide.waitFor()
  finish()
  await page.locator('[data-video-editor] [role=status]').filter({hasText:'В очереди на обработку'}).waitFor()
  phase = 'processing'
  await page.locator('[data-video-editor] [role=status]').filter({hasText:'Обработка видео'}).waitFor()
  await close()
  phase = 'ready'
  await button('Использовать видео').waitFor()
  await button('Посмотреть ролик').waitFor()
  await fit('video')
  assert(await page.getByLabel('Врач',{exact:true}).isChecked())
  console.log(width,'upload and video polling behind guide OK')
  await context.click()
  await guide.waitFor()
  await page.evaluate(() => window.dispatchEvent(new CustomEvent('admin-access-lost',{detail:403})))
  await guide.waitFor({state:'detached'})
  await page.getByText('Доступ закрыт',{exact:true}).waitFor()
  await page.close()
}
try {
  for (const width of [390, 320, 768, 1440]) await check(width)
  assert.deepEqual(errors,[])
} finally { await browser.close() }
