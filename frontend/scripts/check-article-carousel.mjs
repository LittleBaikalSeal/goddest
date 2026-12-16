import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { stripTypeScriptTypes } from 'node:module'
import { runInNewContext } from 'node:vm'
const source = stripTypeScriptTypes(readFileSync(new URL('../src/features/articles/carousel.ts', import.meta.url), 'utf8')).replace(/^export /gm, '')
const { articlePosition } = runInNewContext(`${source}\n;({articlePosition})`)
assert.equal(articlePosition(0).width, 764)
assert.equal(articlePosition(0).height, 558)
assert.equal(articlePosition(0, true).width, 712)
assert.equal(articlePosition(0, true).x, 0)
assert.equal(articlePosition(.5, true).x, 287)
assert.equal(articlePosition(-1).angle, 20)
assert.equal(articlePosition(1).angle, -20)
assert.equal(articlePosition(-2).height, 703)
assert.equal(articlePosition(2).height, 703)
assert.equal(articlePosition(.5).x, (5 + 578) / 2)
for (let offset = -3; offset <= 3; offset += .05) {
  const layout = articlePosition(offset)
  assert(Object.values(layout).every(Number.isFinite))
  assert(layout.width >= 340 && layout.width <= 764)
  assert(layout.height >= 558 && layout.height <= 703)
}
console.log('Article carousel: reference positions, interpolation and offscreen bounds passed.')
