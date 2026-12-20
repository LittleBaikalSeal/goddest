import assert from 'node:assert/strict'
import test from 'node:test'
import { constrainTransform, fillsFrame, frameHeight, imagePlacement } from '../../shared/work-frame.mjs'

test('rotated and dragged photos cover all four corners without changing their aspect ratio', () => {
  for (const image of [{ width: 1400, height: 500 }, { width: 900, height: 1800 }]) {
    for (const rotation of [-179, -90, -37, 0, 29, 90, 179]) {
      const proposed = { scale: 1, rotation, offsetX: .8, offsetY: -.6 }
      assert.equal(fillsFrame(image, proposed), false)
      const fixed = constrainTransform(image, proposed)
      assert.equal(fillsFrame(image, fixed), true)
      const placement = imagePlacement(image, fixed)
      const width = placement.width
      const height = placement.height * frameHeight
      assert.ok(Math.abs(width / height - image.width / image.height) < 1e-8)
      const a = -rotation * Math.PI / 180
      for (const x of [-.5, .5]) for (const y of [-frameHeight / 2, frameHeight / 2]) {
        const px = x - fixed.offsetX
        const py = y - fixed.offsetY
        assert.ok(Math.abs(px * Math.cos(a) - py * Math.sin(a)) <= width / 2 + 1e-8)
        assert.ok(Math.abs(px * Math.sin(a) + py * Math.cos(a)) <= height / 2 + 1e-8)
      }
    }
  }
})
