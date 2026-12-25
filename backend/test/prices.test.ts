import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import test from 'node:test'
import { priceIndex, servicePrice, type Rate, type Selection } from '../src/features/prices/selection.js'
import { priceItem, selectionFields } from '../src/features/prices/write.js'

const rate = (id: string, priceKind: Rate['priceKind'], ...values: number[]): Rate => ({
  id, priceKind, options: values.map(amount => ({ amount })), placements: [],
})

test('service quote uses current amounts only, independently of display or unavailable amounts', () => {
  const unknown = rate('unknown', 'unspecified')
  const six = rate('six', 'fixed', 600000)
  const low = rate('low', 'fixed', 110000)
  const exact = { amount: 600000, priceFrom: false }
  const hidden = { amount: null, priceFrom: false }
  assert.deepEqual(servicePrice([], true), hidden)
  assert.deepEqual(servicePrice([unknown], true), hidden)
  assert.deepEqual(servicePrice([six], false), hidden)
  assert.deepEqual(servicePrice([six, unknown, six], true), exact)
  assert.deepEqual(servicePrice([low, six], true), { amount: 110000, priceFrom: true })
  assert.deepEqual(servicePrice([rate('from', 'from', 110000)], true), { amount: 110000, priceFrom: true })
  assert.deepEqual(servicePrice([rate('range', 'range', 350000)], true), { amount: 350000, priceFrom: true })
  assert.deepEqual(servicePrice([rate('zero', 'fixed', 0)], true), { amount: 0, priceFrom: false })
  const discounted = { ...six, options: [{ amount: 350000, oldAmount: 500000 }] }
  assert.deepEqual(servicePrice([discounted], true), { amount: 350000, priceFrom: false })
  const alternatives = {
    ...rate('partial', 'alternatives'),
    options: [{ amount: 1800000, oldAmount: 1800000 }, { amount: 1500000, oldAmount: 1600000 }],
  }
  assert.deepEqual(servicePrice([alternatives], true), { amount: 1500000, priceFrom: true })
})

function placed(id: string, groups: string[], position = 0, amount = 100): Rate {
  return { ...rate(id, 'fixed', amount), placements: groups.map(categoryId => ({ categoryId, position })) }
}
function select(priceCategoryIds: string[], priceItemIds: string[] = []): Selection {
  return { showPrice: true, priceCategoryIds, priceItemIds }
}

test('direct links precede subtrees, ties use UUID, and empty or unreachable branches cannot leak', () => {
  const index = priceIndex([
    { id: 'hidden-child', parentId: 'missing', position: 0 },
    { id: 'nested', parentId: 'child', position: 0 },
    { id: 'another', parentId: null, position: 2 },
    { id: 'root', parentId: null, position: 0 },
    { id: 'empty', parentId: null, position: 1 },
    { id: 'child', parentId: 'root', position: 0 },
  ], [
    placed('d', ['child', 'another', 'hidden-child']),
    placed('unavailable', ['hidden-child'], 0, 1),
    placed('b', ['root']),
    placed('c', ['root'], 1),
    placed('a', ['root']),
    placed('e', ['nested']),
    placed('f', ['another'], 1),
    placed('orphan', []),
  ])
  const all = index.list()
  assert.deepEqual(all.categories.map(c => c.id), ['root', 'child', 'nested', 'another'])
  assert.deepEqual(all.items.map(i => i.id), ['a', 'b', 'c', 'd', 'e', 'f'])
  const service = index.list(select(['child', 'root'], ['c', 'unavailable', 'orphan']))
  assert.deepEqual(service.items.map(i => i.id), ['c', 'd', 'e', 'a', 'b'])
  assert.deepEqual(service.categories.map(c => c.id), ['root', 'child', 'nested'])
  assert.deepEqual(service.items[1].placements.map(p => p.categoryId), ['child'])
  assert.deepEqual(servicePrice(service.items, true), { amount: 100, priceFrom: false })
  assert.deepEqual(index.list(select(['missing'], ['unavailable'])), { items: [], categories: [] })
  assert.deepEqual(index.list(select([])), { items: [], categories: [] })
  assert.deepEqual(index.select(select(['another', 'root'], ['d'])).map(i => i.id), ['d', 'f', 'a', 'b', 'c', 'e'])
  assert.deepEqual(index.select(select([], ['d']))[0].placements.map(p => p.categoryId), ['child', 'another'])
})

test('price selection and money reject duplicate links, invalid bounds and fake discounts', () => {
  const id = randomUUID()
  assert.equal(selectionFields.safeParse(select([], [id, id.toUpperCase()])).success, false)
  const sample = {
    title: 'П'.repeat(520), medicalCode: '', description: '', isNew: false, position: 0, durationMin: null,
    imageId: null, placements: [{ categoryId: id, position: 0 }],
  }
  const price = (amount: number, oldAmount: number | null = null, amountMax: number | null = null) =>
    ({ amount, oldAmount, amountMax, label: '' })
  const valid = (priceKind: string, ...options: ReturnType<typeof price>[]) =>
    priceItem.safeParse({ ...sample, options, priceKind }).success
  assert.ok(valid('unspecified'))
  assert.ok(valid('from', price(110000)))
  assert.ok(valid('range', price(350000, null, 500000)))
  assert.ok(valid('alternatives', price(1400000), price(1500000)))
  assert.ok(valid('alternatives', price(1500000, 1600000), price(1800000, 1800000)))
  assert.ok(valid('fixed', price(350000, 500000)))
  assert.ok(!valid('unspecified', price(0)))
  assert.ok(!valid('fixed'))
  assert.ok(!valid('fixed', price(0.1)))
  assert.ok(!valid('fixed', price(Number.MAX_SAFE_INTEGER + 1)))
  assert.ok(!valid('fixed', price(100, 100)))
  assert.ok(!valid('from', price(100, 99)))
  assert.ok(!valid('from', price(100, null, 200)))
  assert.ok(!valid('range', price(100, null, 100)))
  assert.ok(!valid('range', price(100, 200, 300)))
  assert.ok(!valid('alternatives', price(100)))
  assert.ok(!valid('alternatives', price(100), price(200, 200)))
  assert.ok(!valid('alternatives', price(100, 200), price(200, 199)))
  assert.ok(!valid('alternatives', price(100, 200), price(200, null, 300)))
  assert.ok(!priceItem.safeParse({ ...sample, placements: [...sample.placements, ...sample.placements],
    priceKind: 'fixed', options: [price(100)] }).success)
})
