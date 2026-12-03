import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { stripTypeScriptTypes } from 'node:module'
import { runInNewContext } from 'node:vm'
const source = stripTypeScriptTypes(readFileSync(new URL('../src/features/services/serviceMotion.ts', import.meta.url), 'utf8')).replace(/^export /gm, '')
const { servicePose, serviceScroll, serviceProgress } = runInNewContext(`${source}\n;({servicePose, serviceScroll, serviceProgress})`)
const cross = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
function edge([x, , z, angle]) {
  const radians = angle * Math.PI / 180
  const dx = 266 * Math.cos(radians), dz = -266 * Math.sin(radians)
  return [[x - dx, z - dz], [x + dx, z + dz]]
}
function intersects(first, second) {
  if (Math.abs(first[1] - second[1]) >= 683) return false
  const [a, b] = edge(first), [c, d] = edge(second)
  return cross(a, b, c) * cross(a, b, d) < -1e-5 && cross(c, d, a) * cross(c, d, b) < -1e-5
}
assert.equal(servicePose(-1, 6, 1)[0], -415.76, 'left ring cards must open to the left')
assert.equal(servicePose(1, 6, 1)[0], 377.97, 'right ring cards must open to the right')
assert.equal(servicePose(0, 6, 1)[2], 211.99, 'preserve the front Figma face')
for (let count = 1; count <= 6; count++) {
  for (let step = 0; step <= 1000; step++) {
    const fold = step / 1000
    const cards = []
    for (let offset = -6; offset <= 6; offset++) {
      if (count === 1 && offset) continue
      const original = offset >= -count / 2 && offset < count / 2
      if (!original && fold >= .08) continue
      const pose = servicePose(offset, count, original ? fold : 0)
      assert(pose.every(Number.isFinite))
      assert(Math.abs(pose[3]) <= 180, 'never rotate a card through a full revolution')
      for (const previous of cards) assert(!intersects(previous.pose, pose), `Cards ${previous.offset}/${offset} intersect: count=${count}, fold=${fold}`)
      cards.push({ offset, pose })
    }
  }
  for (let offset = -3; offset <= 3; offset += .25) {
    assert.equal(servicePose(offset, count, 0)[0], count === 1 ? 0 : offset * 548)
  }
}
console.log('Services: no panel intersections across 1001 unfold positions for 1–6 cards, including row copies.')

assert.equal(serviceScroll(0).fold, 1)
assert.equal(serviceScroll(1).fold, 0)
assert.equal(serviceScroll(-1).fold, 1)
assert.equal(serviceScroll(2).fold, 0)
let previous = 1
for (let step = 0; step <= 1000; step++) {
  const progress = step / 1000
  const pose = serviceScroll(progress)
  assert(pose.fold <= previous && pose.fold >= 0)
  assert.deepEqual(serviceScroll(progress), serviceScroll(progress), 'no clock or directional state')
  previous = pose.fold
}
console.log('Services: clamped, deterministic, reversible scroll timeline.')
// Every scroll interval changes either rocking or folding, including their join.
for (let step = 1; step <= 2000; step++) {
  const before = serviceScroll((step - 1) / 2000), after = serviceScroll(step / 2000)
  assert(after.rockingTime > before.rockingTime || after.fold < before.fold, 'no dead scroll interval between rocking and unfolding')
  if (after.rockingTime === before.rockingTime) assert(after.fold < .999, 'opening is already moving when rocking ends')
}

assert.equal(serviceProgress(.4, 1800), 0)
assert.equal(serviceProgress(-1799.6, 1800), 1)
assert.equal(serviceProgress(-900, 1800), .5)
for (let offset = -3; offset <= 3; offset++) {
  const left = servicePose(offset - .000001, 6, .04)
  const right = servicePose(offset + .000001, 6, .04)
  assert(left.every((value, axis) => Math.abs(value - right[axis]) < .01), 'continuous near fractional drag slots')
}
