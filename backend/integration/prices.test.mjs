import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import test from 'node:test'
import sharp from 'sharp'
import { auth, media, origin } from './admin-http.mjs'

const admin = origin + '/api/admin/v1/'
const site = origin + '/api/v1/'
const categories = 'price-categories'
const items = 'price-items'
const row = (resource, entity) => resource + '/' + entity.id
const service = page => 'services/' + page.slug
const publicData = async path => {
  const response = await fetch(site + path)
  assert.equal(response.status, 200, path)
  return response.json()
}
const statusCode = async (path, status) => assert.equal((await fetch(path)).status, status, path)
const request = (path, method, data, current, user = 1) => {
  const headers = { authorization: auth(user), 'content-type': 'application/json' }
  if (current) headers['if-match'] = '"' + current.revision + '"'
  return fetch(admin + path, { method, headers, body: JSON.stringify(data) })
}
async function edit(path, method = 'GET', data, current, expected = 200) {
  const response = await request(path, method, data, current)
  const body = response.status === 204 ? null : await response.json()
  assert.equal(response.status, expected, JSON.stringify(body?.error || path))
  if (body?.revision) assert.equal(response.headers.get('etag'), '"' + body.revision + '"')
  return body
}
const create = (resource, data) => edit(resource, 'POST', data, null, 201)
const status = (resource, entity, status = 'published', code = 200) =>
  edit(row(resource, entity) + '/status', 'PATCH', { status }, entity, code)
const publish = async (resource, data) => status(resource, await create(resource, data))
const remove = (resource, entity, code = 204) => edit(row(resource, entity), 'DELETE', undefined, entity, code)
const group = (parentId = null, position = 0) => ({ title: randomUUID(), parentId, position })
const option = (amount, oldAmount = null, amountMax = null) => ({ amount, amountMax, oldAmount, label: '' })
const line = (placements, amount) => ({
  title: randomUUID(), description: '', medicalCode: '', durationMin: null, imageId: null,
  priceKind: 'fixed', options: [option(amount)], placements, isNew: false, position: 0,
})
const place = (categoryId, position = 0) => ({ categoryId, position })
const page = (categoryId, selection) => ({
  title: randomUUID(), categoryId, position: 0, medicalCode: '', description: '', summary: '', cardTitle: '',
  heroImageId: null, cardImageId: null, specialistIds: [], details: [], equipmentIds: [], characteristics: [],
  homePosition: null, cataloguePosition: null, ...selection,
})
async function upload(purpose) {
  const file = await sharp({ create: { width: 110, height: 110, channels: 3, background: 'blue' } }).png().toBuffer()
  const response = await fetch(admin + 'media?purpose=' + purpose, {
    method: 'POST', headers: { authorization: auth(1), 'content-type': 'application/octet-stream' }, body: file,
  })
  assert.equal(response.status, 201)
  return (await response.json()).assetId
}

test('S03/S05/S07/S08: shared tariff, separate showcases, scope, publication and media', async () => {
  await statusCode(admin + 'prices', 401)
  assert.equal((await request(items, 'POST', {}, null, 3)).status, 403)
  const groupRow = await publish('service-categories', group())
  let root = await publish(categories, group())
  const middle = await publish(categories, group(root.id))
  const leaf = await publish(categories, group(middle.id))
  const extra = await publish(categories, group(null, 1))
  await edit(row(categories, root), 'PUT', group(leaf.id), root, 422)
  await remove(categories, middle, 409)
  assert.equal((await publicData(categories)).items.some(c => c.id === root.id), false)
  const imageId = await upload('price')
  const rslData = {
    ...line([place(leaf.id), place(extra.id)], 350000), imageId, title: 'RSL ' + randomUUID(),
    medicalCode: 'А21.01.007', durationMin: 60, isNew: true,
  }
  assert.equal((await request(items, 'POST', rslData, null, 2)).status, 422)
  let rsl = await create(items, rslData)
  const photo = '/api/v1/media/prices/' + rsl.id + '/' + imageId + '/thumb/1.webp'
  const full = photo.replace('/thumb/', '/image/')
  await statusCode(origin + photo, 404)
  await statusCode(origin + full, 404)
  const booking = { priceCategoryIds: [root.id, middle.id], priceItemIds: [rsl.id], showPrice: true }
  const cardImageId = await upload('card')
  const content = {
    ...page(groupRow.id, booking), cardImageId, heroImageId: cardImageId,
    homePosition: 2, cataloguePosition: 1, characteristics: [{ name: 'Формат', value: 'Сеанс' }],
  }
  let first = await publish('services', content)
  const second = await publish('services', {
    ...page(groupRow.id, { ...booking, priceCategoryIds: [extra.id], priceItemIds: [] }),
    homePosition: 1, cataloguePosition: 2, cardImageId,
  })
  assert.equal(first.slug, first.id)
  assert.equal(first.amount, null)
  const local = () => publicData(service(first) + '/prices')
  assert.deepEqual(await local(), { categories: [], items: [] })
  rsl = await status(items, rsl)
  assert.deepEqual(new Set(rsl.serviceIds), new Set([first.id, second.id]))
  const prices = await local()
  assert.deepEqual(prices.items.map(i => i.id), [rsl.id])
  assert.equal(prices.items[0].image, photo)
  for (const hidden of ['revision', 'imageId', 'serviceIds', 'status', 'slug', 'sourceKey']) {
    assert.equal(hidden in prices.items[0], false)
  }
  await statusCode(origin + photo, 200)
  await statusCode(origin + full, 200)
  await statusCode(site + 'services/' + rsl.id, 404)
  await statusCode(site + items + '/' + rsl.id, 404)
  const a = await publicData(service(first))
  assert.equal(a.amount, 350000)
  assert.equal(a.priceFrom, false)
  assert.deepEqual(a.characteristics, content.characteristics)
  await statusCode(origin + a.cardImage, 200)
  for (const key of ['showPrice', 'priceCategoryIds', 'priceItemIds', 'revision', 'status']) assert.equal(key in a, false)
  const preview = await edit('prices/preview', 'POST', booking)
  assert.deepEqual(preview, { items: prices.items, amount: 350000, priceFrom: false })
  const showcases = await publicData('showcases')
  const selected = rows => rows.map(s => s.id).filter(id => [first.id, second.id, rsl.id].includes(id))
  assert.deepEqual(selected(showcases.home), [second.id, first.id])
  assert.deepEqual(selected(showcases.catalogue), [first.id, second.id])

  const changes = { ...rslData, options: [option(325000, 350000)] }
  rsl = await edit(row(items, rsl), 'PUT', changes, rsl)
  for (const page of [first, second]) {
    assert.equal((await publicData(service(page))).amount, 325000)
    assert.deepEqual((await publicData(service(page) + '/prices')).items[0].options, changes.options)
  }
  const newLine = await publish(items, line([place(middle.id)], 60000))
  assert.equal((await publicData(items)).items.some(i => i.id === newLine.id), true)
  assert.deepEqual((await local()).items.map(i => i.id), [rsl.id, newLine.id])
  const updated = await publicData(service(first))
  assert.equal(updated.amount, 60000)
  assert.equal(updated.priceFrom, true)
  assert.equal((await publicData(service(second))).amount, 325000)
  await remove(items, newLine, 409)
  await remove(items, rsl, 409)
  const lower = await status(items, newLine, 'hidden')
  assert.equal((await publicData(service(first))).amount, 325000)

  root = await status(categories, root, 'hidden')
  assert.deepEqual((await local()).items[0].placements, [place(extra.id)])
  rsl = await edit(row(items, rsl), 'PUT', { ...changes, placements: [place(leaf.id)] }, rsl)
  assert.deepEqual(await local(), { items: [], categories: [] })
  assert.equal((await publicData(service(first))).amount, null)
  assert.equal((await publicData(items)).items.some(i => i.id === rsl.id), false)
  await statusCode(origin + photo, 404)
  await statusCode(origin + full, 404)
  assert.equal((await media.pool.query('SELECT media_in_use($1) AS retained', [imageId])).rows[0].retained, true)
  root = await status(categories, root)
  await statusCode(origin + photo, 200)
  await statusCode(origin + full, 200)
  first = await edit(row('services', first), 'PUT', { ...content, showPrice: false }, first)
  assert.equal((await publicData(service(first))).amount, null)
  assert.equal((await local()).items.length, 1)
  first = await status('services', first, 'hidden')
  await statusCode(site + service(first) + '/prices', 404)
  assert.equal((await publicData('showcases')).home.some(s => s.id === first.id), false)
  await remove('services', first)
  await remove('services', second)
  await remove('service-categories', groupRow)
  await remove(items, lower)
  await remove(items, rsl)
  assert.equal((await media.pool.query('SELECT media_in_use($1) AS retained', [imageId])).rows[0].retained, false)
  await statusCode(origin + photo, 404)
  await statusCode(origin + full, 404)
  for (const category of [leaf, middle, root, extra]) await remove(categories, category)
})

test('S10: options, incomplete discounts, SQL integrity, conflict, failed and successful batch order', async () => {
  const cat = await publish(categories, group())
  const category = await publish('service-categories', group())
  const selection = { priceCategoryIds: [cat.id], priceItemIds: [], showPrice: true }
  const subject = await publish('services', page(category.id, selection))
  const valid = { ...line([place(cat.id)], 600000), title: 'П'.repeat(520) }
  const missing = await create(items, { ...valid, placements: [] })
  await status(items, missing, 'published', 422)
  await remove(items, missing)
  const rejected = [
    { priceKind: 'fixed', options: [] },
    { priceKind: 'range', options: [option(200, null, 100)] },
    { priceKind: 'alternatives', options: [option(200)] },
    { priceKind: 'alternatives', options: [option(200, 200), option(300, 300)] },
    { priceKind: 'unspecified' },
    { options: [option(-1)] },
    { options: [option(100, 99)] },
    { placements: [place(cat.id), place(cat.id)] },
    { durationMin: -1 },
    { sourceKey: 'reserved' },
  ]
  for (const data of rejected) await edit(items, 'POST', { ...valid, ...data }, null, 422)
  let current = await publish(items, valid)
  const check = async (amount, priceFrom) => {
    const preview = await edit('prices/preview', 'POST', selection)
    const page = await publicData(service(subject))
    for (const data of [preview, page]) {
      assert.equal(data.amount, amount)
      assert.equal(data.priceFrom, priceFrom)
    }
  }
  await check(600000, false)
  const same = await publish(items, { ...valid, title: randomUUID() })
  await check(600000, false)
  const hidden = await status(items, same, 'hidden')
  for (const [priceKind, options, expected, from] of [
    ['from', [option(110000)], 110000, true],
    ['range', [option(350000, null, 500000)], 350000, true],
    ['alternatives', [option(1400000), option(1500000)], 1400000, true],
    ['alternatives', [{ ...option(1800000, 1800000), label: 'Вариант' }, option(1500000, 1600000)], 1500000, true],
    ['fixed', [option(350000, 500000)], 350000, false],
    ['unspecified', [], null, false],
  ]) {
    current = await edit(row(items, current), 'PUT', { ...valid, priceKind, options }, current)
    await check(expected, from)
    const listed = (await publicData(service(subject) + '/prices')).items
    assert.deepEqual(listed.map(i => i.options), [options])
    assert.equal(listed[0].title, valid.title)
  }
  const path = row(items, current)
  await edit(path, 'PUT', valid, null, 428)
  const attempts = await Promise.all([1, 2].map(position =>
    request(path, 'PUT', { ...valid, position }, current)))
  assert.deepEqual(attempts.map(r => r.status).sort(), [200, 412])
  const winner = await attempts.find(r => r.ok).json()
  const events = await media.pool.query(
    'SELECT new_revision,changes FROM admin_audit WHERE old_revision=$1 AND entity_id=$2', [current.revision, current.id])
  assert.equal(events.rows.length, 1)
  assert.equal(events.rows[0].new_revision, winner.revision)
  assert.deepEqual(new Set(events.rows[0].changes.fields), new Set(Object.keys(valid)))
  assert.ok(!JSON.stringify(events.rows).includes(valid.title))

  for (const sql of [
    'DELETE FROM price_item_options WHERE price_item_id=$1',
    'UPDATE price_item_options SET old_amount=amount WHERE price_item_id=$1',
    'UPDATE price_item_options SET amount=-1 WHERE price_item_id=$1',
    "UPDATE price_items SET price_kind='range' WHERE id=$1",
    'DELETE FROM price_item_categories WHERE price_item_id=$1',
  ]) await assert.rejects(media.pool.query(sql, [current.id]), { code: '23514' })
  assert.equal((await edit(path)).revision, winner.revision)

  const rows = [winner, hidden].map(({ id, revision }, index) => ({ id, revision, position: 100 + index }))
  const batch = items + '/order'
  await edit(batch, 'PATCH', { rows: [rows[0], { ...rows[1], revision: randomUUID() }] }, null, 412)
  assert.equal((await edit(path)).revision, winner.revision)
  const updated = await edit(batch, 'PATCH', { rows })
  await remove('services', subject)
  for (const row of rows) {
    const changed = updated.items.find(item => item.id === row.id)
    assert.equal(changed.position, row.position)
    assert.notEqual(changed.revision, row.revision)
    assert.equal((await media.pool.query(
      "SELECT FROM admin_audit WHERE entity_id=$1 AND action='price_items.order' AND old_revision=$2 AND new_revision=$3",
      [row.id, row.revision, changed.revision])).rowCount, 1)
    await remove(items, changed)
  }
  await remove(categories, cat)
  await remove('service-categories', category)
})

test('7.1: menu uses explicit populated branches, independent positions and per-service exclusions', async () => {
  const section = await publish('service-categories', group())
  let root = await publish(categories, group())
  const child = await publish(categories, group(root.id))
  const leaf = await publish(categories, group(child.id))
  const empty = await publish(categories, group())
  const tariff = await publish(items, line([place(leaf.id)], 60000))
  const selection = { priceCategoryIds: [child.id, root.id, empty.id], priceItemIds: [tariff.id], showPrice: true }
  const input = { ...page(section.id, selection), cataloguePosition: 0, homePosition: 1 }
  const settings = { menuPosition: 9, hiddenMenuCategoryIds: [root.id] }
  for (const invalid of [
    { menuPosition: -1 }, { menuPosition: 100000 }, { hiddenMenuCategoryIds: [leaf.id] },
    { hiddenMenuCategoryIds: [root.id, root.id] },
  ]) await edit('services', 'POST', { ...input, ...invalid }, null, 422)
  let first = await publish('services', input)
  const base = await publicData(service(first))
  assert.equal(base.menuPosition, null)
  assert.deepEqual(base.menuCategories, [])
  const before = await publicData(service(first) + '/prices')
  const path = row('services', first)
  const original = first
  first = await edit(path, 'PUT', { ...input, ...settings }, first)
  await edit(path, 'PUT', input, original, 412)
  const audit = await media.pool.query(
    'SELECT changes FROM admin_audit WHERE entity_id=$1 AND new_revision=$2', [first.id, first.revision])
  assert.ok(audit.rows[0].changes.fields.includes('hiddenMenuCategoryIds'))
  assert.ok(audit.rows[0].changes.fields.includes('menuPosition'))
  first = await edit(path, 'PUT', input, first)
  assert.deepEqual(first.hiddenMenuCategoryIds, [root.id])
  assert.equal(first.menuPosition, 9)
  const second = await publish('services', { ...input, title: randomUUID(), menuPosition: 1 })
  const direct = await publish('services', {
    ...input, title: randomUUID(), menuPosition: 0, priceCategoryIds: [],
  })
  const selected = async () => (await publicData('showcases')).menu
    .filter(s => [first.id, second.id, direct.id].includes(s.id))
  const menu = await selected()
  assert.deepEqual(menu.map(s => s.id), [direct.id, second.id, first.id])
  assert.deepEqual(menu.map(s => s.menuCategories.map(c => c.id)), [[], [child.id, root.id], [child.id]])
  assert.deepEqual(menu[2].menuCategories, [{ id: child.id, title: child.title }])
  assert.equal('hiddenMenuCategoryIds' in menu[2], false)
  assert.equal(menu[2].amount, base.amount)
  assert.equal(menu[2].cataloguePosition, 0)
  assert.equal(menu[2].homePosition, 1)
  assert.deepEqual(await publicData(service(first) + '/prices'), before)
  root = await status(categories, root, 'hidden')
  assert.deepEqual((await selected()).map(s => s.menuCategories), [[], [], []])
  root = await status(categories, root)
  first = await edit(path, 'PUT', { ...input, menuPosition: null, hiddenMenuCategoryIds: [] }, first)
  assert.deepEqual(first.hiddenMenuCategoryIds, [])
  assert.deepEqual((await selected()).map(s => s.id), [direct.id, second.id])
  const hidden = await status('services', second, 'hidden')
  assert.deepEqual((await selected()).map(s => s.id), [direct.id])
  for (const entity of [direct, hidden, first]) await remove('services', entity)
  await remove('service-categories', section)
  await remove(items, tariff)
  for (const entity of [leaf, child, root, empty]) await remove(categories, entity)
})

test('7.1: category photos, publication, service cardinality, ownership and retained media', async () => {
  const imageId = await upload('price')
  const category = { ...group(), imageId }
  assert.equal((await request(categories, 'POST', category, null, 2)).status, 422)
  let root = await publish(categories, category)
  const child = await publish(categories, group(root.id))
  const thumb = (owner, entity, asset) => '/api/v1/media/' + owner + '/' + entity.id + '/' + asset + '/thumb/1.webp'
  const source = thumb(categories, root, imageId)
  const file = 'media/' + imageId
  await statusCode(origin + source, 404)
  await remove('media', { id: imageId, revision: (await edit(file)).revision }, 409)
  assert.equal((await request(file + '/image', 'GET', undefined, null, 2)).status, 200)
  const price = line([place(child.id)], 150000)
  let item = await publish(items, price)
  const categoryImage = async () => (await publicData(categories)).items.find(c => c.id === root.id)?.image
  assert.equal(await categoryImage(), source)
  await statusCode(origin + source, 200)
  await statusCode(origin + source.replace('/thumb/', '/original/'), 404)
  await statusCode(origin + source.replace(root.id, child.id), 404)
  const cardImageId = await upload('card')
  const area = await publish('service-categories', group())
  const selection = { showPrice: true, priceCategoryIds: [root.id], priceItemIds: [item.id] }
  const input = { ...page(area.id, selection), cardImageId }
  let first = await publish('services', input)
  const card = thumb('services', first, cardImageId)
  const local = async () => (await publicData(service(first) + '/prices')).items[0]
  assert.equal((await local()).serviceImage, card)
  assert.equal((await local()).image, null)
  assert.equal((await edit(row(items, item))).serviceImage, card)
  await statusCode(origin + card, 200)
  const own = await upload('price')
  item = await edit(row(items, item), 'PUT', { ...price, imageId: own }, item)
  assert.equal((await local()).image, thumb('prices', item, own))
  assert.equal((await local()).serviceImage, card)
  item = await edit(row(items, item), 'PUT', price, item)
  assert.equal((await local()).image, null)
  assert.equal((await local()).serviceImage, card)
  let other = await publish('services', { ...page(area.id, selection), priceItemIds: [], heroImageId: cardImageId })
  assert.equal((await local()).serviceImage, null)
  assert.equal((await edit(row(items, item))).serviceImage, null)
  await statusCode(origin + thumb('services', other, cardImageId), 404)
  other = await status('services', other, 'hidden')
  assert.equal((await local()).serviceImage, card)
  first = await edit(row('services', first), 'PUT', { ...input, heroImageId: cardImageId, cardImageId: null }, first)
  assert.equal((await local()).serviceImage, null)
  await statusCode(origin + card, 404)
  const update = (patch, ref = root) => edit(row(categories, root), 'PUT', {
    title: root.title, position: 1, parentId: null, ...patch,
  }, ref)
  root = await update({})
  assert.equal(root.imageId, imageId)
  assert.equal(root.image, source)
  const legacy = await upload('interior')
  root = await update({ imageId: legacy })
  const fallback = thumb(categories, root, legacy).replace('/thumb/', '/image/')
  assert.equal(await categoryImage(), fallback)
  await statusCode(origin + source, 404)
  await statusCode(origin + fallback, 200)
  root = await status(categories, root, 'hidden')
  await statusCode(origin + fallback, 404)
  assert.equal(await categoryImage(), undefined)
  root = await status(categories, root)
  root = await update({ imageId: null })
  assert.equal(await categoryImage(), null)
  await statusCode(origin + fallback, 404)
  assert.equal((await media.pool.query('SELECT media_in_use($1) AS retained', [legacy])).rows[0].retained, false)
  for (const entity of [first, other]) await remove('services', entity)
  await remove('service-categories', area)
  await remove(items, item)
  for (const entity of [child, root]) await remove(categories, entity)
})
