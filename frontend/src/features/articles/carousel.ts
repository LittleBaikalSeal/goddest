const positions = [
  { x: -972, angle: 35, width: 340, height: 703 },
  { x: -567, angle: 20, width: 340, height: 585 },
  { x: 5, angle: 0, width: 764, height: 558 },
  { x: 578, angle: -20, width: 340, height: 585 },
  { x: 986, angle: -35, width: 340, height: 703 },
]
export function articlePosition(offset: number) {
  const value = Math.max(0, Math.min(4, offset + 2))
  const index = Math.min(3, Math.floor(value))
  const from = positions[index], to = positions[index + 1], progress = value - index
  return {
    x: from.x + (to.x - from.x) * progress,
    angle: from.angle + (to.angle - from.angle) * progress,
    width: from.width + (to.width - from.width) * progress,
    height: from.height + (to.height - from.height) * progress,
  }
}
