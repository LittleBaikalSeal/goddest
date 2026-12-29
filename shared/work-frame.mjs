export const frameHeight = 7 / 10
export const frameAspectRatio = '10 / 7'
export const maxZoom = 16
export const defaultTransform = Object.freeze({ offsetX: 0, offsetY: 0, scale: 1, rotation: 0 })

function geometry(image, rotation) {
  const ratio = image.width / image.height
  const width = Math.max(1, frameHeight * ratio)
  const height = width / ratio
  const angle = rotation * Math.PI / 180
  const cos = Math.cos(angle)
  const sin = Math.sin(angle)
  const requiredX = (Math.abs(cos) + frameHeight * Math.abs(sin)) / 2
  const requiredY = (Math.abs(sin) + frameHeight * Math.abs(cos)) / 2
  return { width, height, cos, sin, requiredX, requiredY }
}

export function minimumScale(image, rotation) {
  const { width, height, requiredX, requiredY } = geometry(image, rotation)
  return Math.max(1, 2 * requiredX / width, 2 * requiredY / height)
}

function movementLimits(image, transform) {
  const { width, height, cos, sin, requiredX, requiredY } = geometry(image, transform.rotation)
  const scale = Math.min(maxZoom, Math.max(minimumScale(image, transform.rotation), transform.scale))
  const limitX = Math.max(0, width * scale / 2 - requiredX)
  const limitY = Math.max(0, height * scale / 2 - requiredY)
  return { cos, sin, scale, limitX, limitY }
}

// Intersect the two photo-axis constraints while holding the other screen coordinate fixed.
export function offsetRanges(image, transform) {
  const { cos, sin, limitX, limitY } = movementLimits(image, transform)
  function range(current, constraints) {
    let min = -Infinity
    let max = Infinity
    for (const [factor, shift, limit] of constraints) {
      if (Math.abs(factor) < 1e-12) continue
      const center = -shift / factor
      const radius = limit / Math.abs(factor)
      min = Math.max(min, center - radius)
      max = Math.min(max, center + radius)
    }
    // At the minimum zoom a rotated frame can touch both edges.
    return max - min < 1e-12 ? { min: current, max: current } : { min, max }
  }
  const { offsetX, offsetY } = transform
  return {
    horizontal: range(offsetX, [[cos, offsetY * sin, limitX], [-sin, offsetY * cos, limitY]]),
    vertical: range(offsetY, [[sin, offsetX * cos, limitX], [cos, -offsetX * sin, limitY]]),
  }
}

export function constrainTransform(image, transform) {
  const { cos, sin, scale, limitX, limitY } = movementLimits(image, transform)
  // Project the center into the rotated photo's axes before clamping to the frame.
  const x = Math.max(-limitX, Math.min(limitX, transform.offsetX * cos + transform.offsetY * sin))
  const y = Math.max(-limitY, Math.min(limitY, -transform.offsetX * sin + transform.offsetY * cos))
  return { offsetX: x * cos - y * sin, offsetY: x * sin + y * cos, scale, rotation: transform.rotation }
}

export function fillsFrame(image, transform) {
  const { offsetX, offsetY, scale, rotation } = transform
  if (![offsetX, offsetY, scale, rotation].every(Number.isFinite) || Math.abs(rotation) > 180) return false
  const safe = constrainTransform(image, transform)
  return ['offsetX', 'offsetY', 'scale'].every((key) => Math.abs(safe[key] - transform[key]) < 1e-8)
}

export function imagePlacement(image, transform) {
  const { width, height } = geometry(image, transform.rotation)
  return {
    left: 0.5 + transform.offsetX,
    top: 0.5 + transform.offsetY / frameHeight,
    width: width * transform.scale,
    height: height * transform.scale / frameHeight,
    rotation: transform.rotation,
  }
}
