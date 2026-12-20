import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { stripTypeScriptTypes } from 'node:module'
import { runInNewContext } from 'node:vm'
const source = stripTypeScriptTypes(readFileSync(new URL('../src/features/reviews/reviewRibbon.ts', import.meta.url), 'utf8')).replace(/^export /gm, '')
const { reviewColumns, ribbonDuration, ribbonItems } = runInNewContext(`${source}\n;({ reviewColumns, ribbonDuration, ribbonItems })`)
assert.equal(reviewColumns.length, 5)
assert.equal(ribbonItems([]).length, 0)
for (const count of [1, 2, 5, 6, 10, 20, 100, 500]) {
  const reviews = Array.from({ length: count }, (_, id) => ({ id }))
  const items = ribbonItems(reviews)
  assert(items.length * 272 > 1080)
  assert(items.every((review, index) => review === reviews[index % count]))
  assert(items.length <= 10)
  assert.equal(new Set(items).size, Math.min(10, count))
}
const mixed = Array.from({ length: 25 }, (_, i) => ({ variant: i ? 'text' : 'video' }))
const sample = ribbonItems(mixed)
assert.equal(ribbonDuration(sample, mixed, true), sample.length * 425 / 32)
const previousSpeed = (24 * 304 + 393) / ((24 * 272 + 393) / 32)
assert.ok(Math.abs((9 * 304 + 393) / ribbonDuration(sample, mixed, false) - previousSpeed) < 1e-6)
for (let index = 1; index < reviewColumns.length; index++) {
  assert.equal(reviewColumns[index].left - reviewColumns[index - 1].left - 540, 16)
  assert.notEqual(reviewColumns[index].direction, reviewColumns[index - 1].direction)
}
console.log('Reviews: independent alternating columns; no gaps for short approved lists.')
