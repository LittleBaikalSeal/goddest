import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { parsePrice, pricePlan } from '../scripts/price-import.mjs'
import { checkInitialCatalogue } from '../scripts/import-prices.mjs'
import { initialPricePageIds } from '../migrations/1797465619000-service-pricing.mjs'
import { priceIndex, servicePrice } from '../src/features/prices/selection.js'
import { priceItem } from '../src/features/prices/write.js'

test('demo preflight rejects any changed page slug or edited initial root before replacing placements', () => {
  const rates = [
    'integrative', 'online-integrative', 'expert', 'cosmetologist-integrative', 'initial-yakubovskaya',
    'follow-up-yakubovskaya', 'initial', 'follow-up', 'cosmetologist', 'massage', ...initialPricePageIds,
  ]
  const pages = [
    'skin-diagnostics', 'hair-removal', 'massage-ulyanovsk', 'aesthetics', 'spa', 'acne',
    'injections', 'hardware', 'skin-lesion-removal', 'trichology', 'body-contouring',
  ].map(slug => ({ slug }))
  const roots = [
    ['service:consultations', 'Консультации'],
    ['service:epigenetics', 'Эпигенетика'],
    ['service:cleansing', 'Чистка лица'],
  ].map(([source_key, title], position) => ({ source_key, title, position, parent_id: null, status: 'published' }))
  const placements = rates.map((slug, placement_position) => ({
    source_key: 'service:' + slug, placement_position,
  }))
  checkInitialCatalogue(roots.toReversed(), pages.toReversed(), placements.toReversed())
  assert.throws(() => checkInitialCatalogue(roots, [...pages, {slug:rates[0]}], placements), /Service addresses/)
  for (const [i, placement] of placements.entries()) {
    const changed = placements.with(i, { ...placement, placement_position: 99 })
    assert.throws(() => checkInitialCatalogue(roots, pages, changed), /initial placement/)
  }
  for (const index of pages.keys()) {
    assert.throws(() => checkInitialCatalogue(roots, pages.with(index, { slug: 'unrelated' }), placements), /Service addresses/)
  }
  for (const [index, root] of roots.entries()) {
    for (const edit of [{ title: 'Переименовано' }, { parent_id: randomUUID() }, { position: 99 },
      { status: 'hidden' }, { source_key: 'custom' }]) {
      assert.throws(() => checkInitialCatalogue(roots.with(index, { ...root, ...edit }), pages, placements), /initial category/)
    }
  }
})

test('price source preserves exact cents, ranges, alternatives and partial discounts', () => {
  assert.deepEqual(parsePrice(null), { priceKind: 'unspecified', options: [] })
  assert.equal(parsePrice('от 1100 ₽').options[0].amount, 110000)
  assert.equal(parsePrice('0,05 ₽').options[0].amount, 5)
  assert.equal(parsePrice('3500–5000 ₽').options[0].amountMax, 500000)
  assert.deepEqual(parsePrice('15000/18000 ₽', '16000/18000 ₽'), {
    priceKind: 'alternatives',
    options: [
      { amount: 1500000, amountMax: null, oldAmount: 1600000, label: '' },
      { amount: 1800000, amountMax: null, oldAmount: 1800000, label: '' },
    ],
  })
  for (const bad of ['100-99 ₽', '100/ ₽', '5,001 ₽', 'от 5/7 ₽', '90071992547409,92 ₽', 'цена по запросу'])
    assert.throws(() => parsePrice(bad))
  assert.throws(() => parsePrice('100/200 ₽', '200 ₽'))
  assert.throws(() => parsePrice('100/200 ₽', '100/200 ₽'))
  assert.throws(() => parsePrice('100/200 ₽', '300/100 ₽'))
  assert.throws(() => parsePrice(null, '100 ₽'))
})

test('old price snapshot covers every placement, with one explicitly shared demo pair', () => {
  const { summary, categories, items, links } = pricePlan()
  assert.deepEqual(summary.counts, { fixed: 386, from: 30, range: 3, alternatives: 57, unspecified: 1 })
  assert.deepEqual([summary.roots, summary.blocks, summary.placements, summary.items, summary.discounts,
    summary.duplicates.length], [29, 45, 477, 476, 5, 11])
  assert.deepEqual(summary.excluded, ['Цены'])
  assert.deepEqual(items.filter(i => i.placements.length > 1).map(i => i.placements.map(p => p.position)), [[275, 297]])
  assert.equal(new Set(items.map(i => i.key)).size, items.length)
  const ids = new Map(categories.map(c => [c.key, randomUUID()]))
  const itemsByKey = new Map(items.map(item => [item.key, randomUUID()]))
  const tree = categories.map(c => ({ id: ids.get(c.key), parentId: c.parent ? ids.get(c.parent) : null, position: c.position }))
  const rows = items.map(({ key, placements, ...item }) => ({
    ...priceItem.parse({ ...item, placements: placements.map(p => ({ categoryId: ids.get(p.category), position: p.position })) }),
    id: itemsByKey.get(key),
  }))
  const index = priceIndex(tree, rows)
  const select = slug => {
    const link = links.find(l => l.slug === slug)
    return index.select({ priceCategoryIds: link.categories.map(key => ids.get(key)), priceItemIds: link.items.map(key => itemsByKey.get(key)), showPrice: true })
  }
  for (const [slug, count, amount] of [['spa', 21, 475000], ['hair-removal', 65, 60000],
    ['injections', 25, 1350000], ['acne', 8, 65000]]) {
    const selected = select(slug)
    assert.equal(selected.length, count)
    assert.deepEqual(servicePrice(selected, true), { amount, priceFrom: true })
  }
  const lasers = select('hair-removal')
  assert.equal(lasers.filter(i => i.position >= 410 && i.position <= 461).length, 52)
  assert.equal(lasers.filter(i => i.position >= 462 && i.position <= 474).length, 13)
  const shared = select('hardware').find(i => i.position === 275)
  assert.ok(shared && select('body-contouring').some(i => i.id === shared.id))
  assert.equal(shared.durationMin, 60)
  assert.ok(select('spa').every(i => i.position >= 379 && i.position <= 399))
})

test('the reviewed RSL pair must still match and the anomalous header must stay excluded', () => {
  const source = JSON.parse(readFileSync(new URL('../scripts/prices-2026-12-25.json', import.meta.url), 'utf8'))
  source.rows[296][4] = '3501 ₽'
  assert.throws(() => pricePlan(source))
  source.rows[296][4] = '3500 ₽'
  source.rows[5][2] = 'Цены'
  assert.throws(() => pricePlan(source))
})
