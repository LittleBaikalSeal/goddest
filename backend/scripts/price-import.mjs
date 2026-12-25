import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { initialPricePageIds } from '../migrations/1797465619000-service-pricing.mjs'

const source = new URL('./prices-2026-12-25.json', import.meta.url)
export const demoPrefix = 'demo:2026-12-25:'
const consultations = ['integrative', 'online-integrative', 'expert', 'cosmetologist-integrative',
  'initial-yakubovskaya', 'follow-up-yakubovskaya', 'initial', 'follow-up', 'cosmetologist', 'massage']
const reviewed = new Map([
  ...consultations.map((slug, index) => [index + 1, slug]),
  [205, initialPricePageIds[0]], [211, initialPricePageIds[1]], [214, initialPricePageIds[2]],
])
const categoryKeys = { 169: 'service:consultations', 1471: 'service:epigenetics', 1516: 'service:cleansing' }

function rubles(value) {
  assert.match(value, /^\d+(?:[.,]\d{1,2})?$/)
  const [whole, fraction = ''] = value.split(/[.,]/)
  const cents = Number(whole + fraction.padEnd(2, '0'))
  assert.ok(Number.isSafeInteger(cents))
  return cents
}

function expression(value) {
  assert.match(value, /^\s*(?:от\s+)?\d+(?:[.,]\d{1,2})?(?:\s*[-–/]\s*\d+(?:[.,]\d{1,2})?)*\s*₽\s*$/)
  return value.replace(/\s|₽|от/g, '').split(/[-–/]/).map(rubles)
}

export function parsePrice(value, old = null) {
  if (value === null) {
    assert.equal(old, null)
    return { priceKind: 'unspecified', options: [] }
  }
  const numbers = expression(value)
  const range = /[-–]/.test(value)
  const from = value.includes('от')
  const previous = old === null ? [] : expression(old)
  assert.ok(!from || numbers.length === 1)
  assert.ok(!range || (numbers.length === 2 && !old))
  assert.ok(!old || (!/[-–]|от/.test(old) && previous.length === numbers.length))
  const priceKind = range ? 'range' : from ? 'from' : numbers.length > 1 ? 'alternatives' : 'fixed'
  if (range) assert.ok(numbers[1] > numbers[0])
  if (old) {
    assert.ok(previous.every((n, i) => n >= numbers[i]))
    assert.ok(previous.some((n, i) => n > numbers[i]))
  }
  const options = (range ? numbers.slice(0, 1) : numbers).map((amount, index) => ({
    amount, amountMax: range ? numbers[1] : null, oldAmount: previous[index] ?? null, label: '',
  }))
  return { priceKind, options }
}

function minutes(title) {
  // Do not infer a single duration from alternative intervals or approximate values.
  if (/около|мин\s*\//i.test(title)) return null
  const match = title.match(/(?:(\d+)\s*ч(?:ас[аов]*)?\s*)?(\d+)\s*мин(?:ут)?\.?$/i)
  if (match) return Number(match[1] ?? 0) * 60 + Number(match[2])
  const hours = title.match(/(\d+)\s*ч(?:ас[аов]*)?$/i)
  return hours ? Number(hours[1]) * 60 : null
}

function categoryTree(blocks) {
  const groups = Map.groupBy(blocks, b => b[1])
  const categories = []
  const bySection = new Map()
  function add(key, title, parent = null) {
    categories.push({ key, title, parent, position: categories.length })
    return key
  }
  for (const [title, sections] of groups) {
    const first = sections[0][0]
    const root = add(categoryKeys[first] ?? demoPrefix + 'category:' + first, title)
    const laser = first === 2711
    const alex = laser && add(demoPrefix + 'alex', 'Александритовый лазер', root)
    const diode = laser && add(demoPrefix + 'diode', 'Диодный лазер', root)
    for (const [id, , label] of sections) {
      const parent = laser ? (id >= 3040 ? diode : alex) : root
      const key = categoryKeys[id] ?? demoPrefix + 'section:' + id
      bySection.set(id, sections.length === 1 ? root : add(key, label, parent))
    }
  }
  return { categories, bySection }
}

export function pricePlan(snapshot = JSON.parse(readFileSync(source, 'utf8'))) {
  const { categories, bySection } = categoryTree(snapshot.blocks)
  const byId = new Map()
  const duplicates = []
  const signatures = new Map()
  const counts = {}
  let discounts = 0
  for (const [id, block, title, code, price, old, discount] of snapshot.rows) {
    assert.equal(id, byId.size + 1)
    assert.ok(bySection.has(block) && title.trim() && title.trim() !== 'Цены')
    assert.equal(Boolean(old), Boolean(discount))
    if (discount) discounts++
    const signature = JSON.stringify([title, code, price, old])
    if (signatures.has(signature)) duplicates.push([signatures.get(signature), id])
    else signatures.set(signature, id)
    const parsed = parsePrice(price, old)
    counts[parsed.priceKind] = (counts[parsed.priceKind] ?? 0) + 1
    const placement = { category: bySection.get(block), position: id }
    // Only this reviewed pair is shared in the demonstration.
    if (id === 297) {
      assert.equal(signatures.get(signature), 275)
      byId.get(275).placements.push(placement)
      byId.set(id, byId.get(275))
      continue
    }
    const key = reviewed.has(id) ? 'service:' + reviewed.get(id) : demoPrefix + 'row:' + id
    byId.set(id, { key, title, medicalCode: code ?? '', description: '', isNew: id === 1,
      imageId: null, durationMin: minutes(title), position: id, placements: [placement], ...parsed })
  }
  const items = [...new Set(byId.values())]
  const links = [
    { slug: 'spa', categories: [bySection.get(2559), bySection.get(2626)] },
    { slug: 'hair-removal', categories: [demoPrefix + 'category:2711'] },
    { slug: 'body-contouring', categories: [demoPrefix + 'category:1918'], items: [295] },
    { slug: 'hardware', categories: [bySection.get(2028)] },
    { slug: 'injections', categories: [bySection.get(239)] },
    { slug: 'acne', categories: [bySection.get(1776)], items: [1, 205, 211, 214, 252, 476] },
  ].map(link => ({ ...link, items: (link.items ?? []).map(id => byId.get(id).key) }))
  const summary = { source: snapshot.source, date: snapshot.date, excluded: snapshot.excluded,
    roots: categories.filter(c => !c.parent).length, blocks: bySection.size, categories: categories.length,
    placements: byId.size, items: items.length, counts, discounts, duplicates }
  return { categories, items, links, summary }
}
