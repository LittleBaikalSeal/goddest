import { useEffect, useRef } from 'react'

// Only the smooth light field is sampled here. Grain and lettering stay at native resolution.
const width = 128
const height = 70
const tau = Math.PI * 2
const sinTable = Float32Array.from({ length: 4096 }, (_, i) => Math.sin(i * tau / 4096))
const sin = (angle: number) => sinTable[Math.round(angle * (4096 / tau)) & 4095]
const cos = (angle: number) => sin(angle + Math.PI / 2)

// Precompute soft light at 90% opacity so card-sized layers need no live blend pass.
function metalPalette(metal: string) {
  const palette = new Uint8ClampedArray(256 * 3)
  for (let channel = 0; channel < 3; channel++) {
    const base = parseInt(metal.slice(1 + channel * 2, 3 + channel * 2), 16) / 255
    for (let i = 0; i < 256; i++) {
      const amount = i / 127.5 - 1
      const range = amount < 0 ? base * (1 - base) : Math.sqrt(base) - base
      palette[i * 3 + channel] = 255 * (base + .9 * amount * range)
    }
  }
  return palette
}

function paint(image: ImageData, palette: Uint8ClampedArray, time: number, x: number, y: number, strength: number) {
  const pixels = image.data
  let offset = 0
  for (let row = 0; row < height; row++) {
    const v = (row + .5) / height
    const py = .5 - v
    for (let col = 0; col < width; col++) {
      const u = (col + .5) / width
      const px = (u - .5) * width / height
      const proximity = strength ? strength * Math.exp(-7 * ((u - x) ** 2 + (v - y) ** 2)) : 0
      const wave = sin(3.1 * py + 1.9 * px + .45 * time) + .5 * cos(4.4 * px - 2.8 * py - .32 * time)
      const phase = 5.3 * px - 3.2 * py + 1.35 * wave - time + 1.6 * proximity
      const broad = .5 + .5 * cos(phase)
      const satin = .5 + .5 * cos(2 * phase + wave)
      const light = 255 * (.12 + .7 * broad + .22 * satin * satin * satin * satin + .13 * proximity)
      const tone = Math.min(255, Math.round(light)) * 3
      pixels[offset++] = palette[tone]
      pixels[offset++] = palette[tone + 1]
      pixels[offset++] = palette[tone + 2]
      pixels[offset++] = 255
    }
  }
}

export function Gradient({ metal, speed, phase, className }: { metal: string; speed: number; phase: number; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current
    const card = canvas?.closest('button')
    const ctx = canvas?.getContext('2d')
    if (!canvas || !card || !ctx) return

    const palette = metalPalette(metal)
    const image = ctx.createImageData(width, height)
    const reduce = matchMedia('(prefers-reduced-motion: reduce)')
    const controller = new AbortController()
    const { signal } = controller
    let visible = false
    let frame = 0
    let last = 0
    let time = phase
    let x = .5
    let y = .5
    let strength = 0

    const draw = (now: number) => {
      const dt = last ? Math.min(64, now - last) : 0
      last = now
      time += dt * speed / 1000
      strength *= Math.exp(-dt / 380)
      if (strength < .002 || reduce.matches) strength = 0
      paint(image, palette, time, x, y, strength)
      ctx.putImageData(image, 0, 0)
      if (!reduce.matches) frame = requestAnimationFrame(draw)
    }

    const update = () => {
      cancelAnimationFrame(frame)
      last = 0
      if (visible && !document.hidden) draw(performance.now())
    }
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting
      update()
    })
    observer.observe(card)
    card.addEventListener('pointermove', event => {
      if (reduce.matches) return
      const rect = card.getBoundingClientRect()
      const u = (event.clientX - rect.left) / rect.width
      x = card.getAttribute('aria-expanded') === 'true' ? 1 - u : u
      y = (event.clientY - rect.top) / rect.height
      strength = 1
    }, { signal })
    document.addEventListener('visibilitychange', update, { signal })
    reduce.addEventListener('change', update, { signal })
    return () => {
      observer.disconnect()
      controller.abort()
      cancelAnimationFrame(frame)
    }
  }, [metal, speed, phase])

  return <canvas ref={ref} className={className} width={width} height={height} aria-hidden="true" />
}
