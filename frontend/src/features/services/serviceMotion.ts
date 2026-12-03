// Original Figma face positions: x, y, depth, rotation around the vertical axis.
const ringFaces = [
  [0, 0, 211.99, 0], [-415.76, -31.5, 0, -65],
  [-455.76, -69.5, -423.98, -115], [-68.57, -97.76, -635.97, -180],
  [344.53, -84.97, -423.98, -245], [377.97, -1.38, 0, -295],
]
const halfWidth = 266
const gap = 16
const radians = Math.PI / 180

function foldedPose(offset: number, count: number) {
  // Match each side of the ring to the same side of the final row.
  const phase = -offset * ringFaces.length / count
  const step = Math.floor(phase), blend = phase - step
  const from = ringFaces[((step % ringFaces.length) + ringFaces.length) % ringFaces.length]
  const to = ringFaces[((step + 1) % ringFaces.length + ringFaces.length) % ringFaces.length]
  const angle = from[3] - Math.floor(step / ringFaces.length) * 360 + ((to[3] - from[3] + 360) % 360 - 360) * blend
  return [
    ...from.slice(0, 3).map((value, axis) => value + (to[axis] - value) * blend),
    ((angle + 180) % 360 + 360) % 360 - 180,
  ]
}

function hingedPosition(offset: number, count: number, fold: number) {
  const direction = Math.sign(offset)
  let x = 0, z = ringFaces[0][2] * fold
  for (let step = 1; step <= Math.abs(offset); step++) {
    const before = foldedPose(direction * (step - 1), count)[3] * fold * radians
    const after = foldedPose(direction * step, count)[3] * fold * radians
    const middle = (before + after) / 2
    x += direction * (halfWidth * (Math.cos(before) + Math.cos(after)) + gap * Math.cos(middle))
    z -= direction * (halfWidth * (Math.sin(before) + Math.sin(after)) + gap * Math.sin(middle))
  }
  return [x, z]
}

export function servicePose(offset: number, count: number, fold: number): number[] {
  if (count === 1) return [0, 0, 0, 0]
  if (fold <= 0) return [offset * (halfWidth * 2 + gap), 0, 0, 0]
  // Blend a partially dragged row into integer hinges without a jump on reverse scroll.
  if (!Number.isInteger(offset)) {
    const left = Math.floor(offset), blend = offset - left
    const a = servicePose(left, count, fold), b = servicePose(left + 1, count, fold)
    return a.map((value, axis) => value + (b[axis] - value) * blend)
  }
  // Folding uses stationary integer slots; dragging is enabled only in the flat row.
  const initial = foldedPose(offset, count)
  const start = hingedPosition(offset, count, 1)
  const current = hingedPosition(offset, count, fold)
  // Clear the irregular Figma offsets early, before neighboring panels turn past them.
  const correction = fold ** 8
  return [
    current[0] + (initial[0] - start[0]) * correction,
    initial[1] * fold,
    current[1] + (initial[2] - start[1]) * correction,
    initial[3] * fold,
  ]
}

// Physical scroll distance in CSS pixels, independent of input device.
export const serviceScrollDistance = 1800
export function serviceScroll(progress: number) {
  // Start opening before the last Figma rotation settles; omit its trailing hold.
  const unfoldStart = 3072 * .7915
  const rockingEnd = 3072 * .8419
  const time = Math.max(0, Math.min(1, progress)) * (unfoldStart + 2800)
  const unfold = Math.max(0, Math.min(1, (time - unfoldStart) / 2800))
  return { fold: (1 + Math.cos(unfold * Math.PI)) / 2, rockingTime: Math.min(rockingEnd, time) }
}

export function serviceProgress(top: number, distance: number) {
  // Native scroll positions are rounded to device pixels while layout can be fractional.
  if (top >= -1) return 0
  if (-top >= distance - 1) return 1
  return Math.max(0, Math.min(1, -top / Math.max(1, distance)))
}
