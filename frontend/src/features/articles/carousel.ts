const positions = [
  { x: -972, angle: 35, width: 340, height: 703 },
  { x: -567, angle: 20, width: 340, height: 585 },
  { x: 5, angle: 0, width: 764, height: 558 },
  { x: 578, angle: -20, width: 340, height: 585 },
  { x: 986, angle: -35, width: 340, height: 703 },
]
const desktopPositions = positions.map((position, index) => ({
  ...position,
  x: [-1011, -573, 0, 574, 1010][index],
  width: index === 2 ? 712 : position.width,
}))

export function articlePosition(offset: number, desktop = false) {
  const layout = desktop ? desktopPositions : positions
  const value = Math.max(0, Math.min(4, offset + 2))
  const index = Math.min(3, Math.floor(value))
  const from = layout[index], to = layout[index + 1], progress = value - index
  return {
    x: from.x + (to.x - from.x) * progress,
    angle: from.angle + (to.angle - from.angle) * progress,
    width: from.width + (to.width - from.width) * progress,
    height: from.height + (to.height - from.height) * progress,
  }
}
