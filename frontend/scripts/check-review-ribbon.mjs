import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { stripTypeScriptTypes } from 'node:module'
import { runInNewContext } from 'node:vm'
const source = stripTypeScriptTypes(readFileSync(new URL('../src/features/reviews/reviewRibbon.ts', import.meta.url), 'utf8')).replace(/^export /gm, '')
const { reviewColumns, ribbonItems } = runInNewContext(`${source}\n;({ reviewColumns, ribbonItems })`)
assert.equal(reviewColumns.length, 5)
assert.equal(ribbonItems([]).length, 0)
for (const count of [1, 2, 5, 6, 20]) {
  const reviews = Array.from({ length: count }, (_, id) => ({ id }))
  const items = ribbonItems(reviews)
  assert(items.length * 272 > 1080)
  assert(items.every((review, index) => review === reviews[index % count]))
  assert.equal(new Set(items).size, count)
}
for (let index = 1; index < reviewColumns.length; index++) {
  assert.equal(reviewColumns[index].left - reviewColumns[index - 1].left - 540, 16)
  assert.notEqual(reviewColumns[index].direction, reviewColumns[index - 1].direction)
}
console.log('Reviews: independent alternating columns; no gaps for short approved lists.')
