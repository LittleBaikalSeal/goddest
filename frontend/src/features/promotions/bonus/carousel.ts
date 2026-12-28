import type { Program } from '../../loyalty'
import { metals } from './cards'

const count = metals.length
const indexOf = (value: number) => ((value % count) + count) % count
const wrap = (distance: number) => indexOf(distance + count / 2) - count / 2
const step = Math.PI / 16

export function mountCarousel(scene: HTMLElement, content: Program['cards'], onBackChange: (index: number | null) => void) {
  const cards = Array.from(scene.querySelectorAll<HTMLButtonElement>('.bonus-card'))
  const controller = new AbortController()
  const { signal } = controller
  const reduce = matchMedia('(prefers-reduced-motion: reduce)')
  const desktop = matchMedia('(min-width: 960px)')
  const stepWidth = () => desktop.matches ? .49 : .615
  let position = 1
  let target = 1
  let zoom = 0
  let opened = false
  let visibleBack: number | null = null
  let frame = 0
  let previousFrame = 0
  let wheelTimer: number | undefined
  let wheelStart = 0
  let drag: { id: number; x: number; start: number; moved: boolean; time: number; velocity: number } | null = null
  let suppress = false

  function render() {
    const width = scene.clientWidth
    const height = scene.clientHeight
    // The mobile centre is already full-size, with neighbouring cards outside the viewport.
    const span = stepWidth()
    const radius = width * span / Math.sin(step)
    const selected = indexOf(Math.round(target))

    // Keep the reverse side lit until the closing animation has finished.
    const back = opened ? selected : zoom > 0 ? visibleBack : null
    if (back !== visibleBack) {
      visibleBack = back
      onBackChange(back)
    }

    cards.forEach((card, i) => {
      const d = wrap(i - position)
      const angle = d * step * (1 + .26 * zoom)
      // Move the outer edge fully beyond the viewport before wrapping.
      const edge = Math.max(0, Math.abs(d) - 1)
      const x = radius * Math.sin(angle) + Math.sign(d) * edge ** 2 * width * .14
      const drop = desktop.matches ? (i === selected ? .075 : .22) : 0
      const y = radius * (1 - Math.cos(angle)) + height * zoom * drop
      const scale = 1 + (i === selected && desktop.matches ? .49 * zoom : 0)

      // The outer cards sit at different offsets in the unframed layout.
      const side = desktop.matches ? Math.sin(Math.PI * Math.min(Math.abs(d), 3 - 2 * Math.abs(d)) / 2) * (1 - zoom) : 0
      const sideCenter = d < 0 ? 82 : 1785.3
      const offsetX = side * width * (sideCenter / 1856 - .5 - Math.sign(d) * span)
      const offsetY = side * (71 / 1856 * width - radius * (1 - Math.cos(step)))
      const tilt = angle - Math.sign(d) * side * (step - Math.PI / 18)
      const size = scale * (1 - side * (1 - 737 / 765.846))
      card.style.transform = `translate(-50%, -50%) translate(${x + offsetX}px, ${y + offsetY}px) rotate(${tilt}rad) scale(${size})`
      card.style.zIndex = String(100 - Math.round(Math.abs(d) * 40))
      const expanded = String(i === selected && opened)
      if (card.getAttribute('aria-expanded') !== expanded) {
        const { name, condition, cashback } = content[i]
        card.setAttribute('aria-expanded', expanded)
        card.setAttribute('aria-label', opened && i === selected ? `${name}. ${condition}. Кэшбэк ${cashback}` : name)
      }
    })
  }

  function animate(now: number) {
    frame = 0
    const dt = previousFrame ? Math.min(64, now - previousFrame) : 1000 / 60
    previousFrame = now
    const k = reduce.matches ? 1 : 1 - .85 ** (dt * .06)
    position += (target - position) * k
    zoom += (Number(opened) - zoom) * k
    if (Math.abs(target - position) < .001) position = target
    if (Math.abs(Number(opened) - zoom) < .001) zoom = Number(opened)
    render()
    if (position !== target || zoom !== Number(opened)) schedule()
    else previousFrame = 0
  }

  function schedule() {
    if (!frame) frame = requestAnimationFrame(animate)
  }

  function stopWheel() {
    clearTimeout(wheelTimer)
    wheelTimer = undefined
  }

  function move(direction: number, focus = false) {
    stopWheel()
    opened = false
    target = Math.round(target) + direction
    if (focus) cards[indexOf(target)].focus({ preventScroll: true })
    schedule()
  }

  function close() {
    if (!opened) return
    opened = false
    schedule()
  }

  function toggle(card: HTMLButtonElement) {
    stopWheel()
    target += wrap(cards.indexOf(card) - target)
    opened = !opened
    schedule()
  }

  scene.addEventListener('click', event => {
    if (suppress && event.detail) {
      suppress = false
      return
    }
    if (!(event.target instanceof Element) || event.target.closest('.bonus-arrows')) return
    const card = event.target.closest('button')
    if (!card) return close()
    toggle(card)
  }, { signal })
  document.addEventListener('click', event => {
    if (event.target instanceof Node && !scene.contains(event.target)) close()
  }, { signal })

  scene.addEventListener('pointerdown', event => {
    if (event.button !== 0 || !event.isPrimary ||
      (event.target instanceof Element && event.target.closest('.bonus-arrows'))) return
    suppress = false
    if (opened && event.pointerType !== 'touch') return
    drag = { id: event.pointerId, x: event.clientX, start: position, moved: false, time: event.timeStamp, velocity: 0 }
  }, { signal })
  scene.addEventListener('pointermove', event => {
    if (drag?.id === event.pointerId && !opened) {
      const dx = event.clientX - drag.x
      if (drag.moved || Math.abs(dx) >= 6) {
        if (!drag.moved) {
          stopWheel()
          drag.moved = true
          scene.setPointerCapture(event.pointerId)
        }
        const next = drag.start - dx / (scene.clientWidth * stepWidth())
        const dt = Math.max(1, event.timeStamp - drag.time)
        drag.velocity += ((next - position) / dt - drag.velocity) * (1 - Math.exp(-dt / 40))
        drag.time = event.timeStamp
        position = target = next
        schedule()
      }
    }
  }, { signal })

  function finish(event: PointerEvent) {
    if (drag?.id !== event.pointerId) return
    if (drag.moved) {
      suppress = true
      const coast = event.type === 'pointerup' && !reduce.matches
        ? drag.velocity * 160 * Math.exp(-(event.timeStamp - drag.time) / 65) : 0
      target = Math.round(position + Math.max(-2, Math.min(2, coast)))
      schedule()
    } else if (event.type === 'pointerup' && event.pointerType === 'touch') {
      // Browsers may discard the first synthetic click after a swipe. Handle
      // the tap on release, and ignore its compatibility click if one arrives.
      const card = event.target instanceof Element && event.target.closest('button')
      if (card && cards.includes(card) && Math.abs(event.clientX - drag.x) < 6) {
        suppress = true
        toggle(card)
      }
    }
    drag = null
  }
  window.addEventListener('pointerup', finish, { signal })
  scene.addEventListener('pointercancel', finish, { signal })
  scene.addEventListener('wheel', event => {
    const horizontal = Math.abs(event.deltaX) > Math.abs(event.deltaY)
    if (opened || drag || event.ctrlKey || (!event.shiftKey && !horizontal)) return
    const delta = horizontal ? event.deltaX : event.deltaY
    if (!delta) return
    event.preventDefault()
    const width = scene.clientWidth
    const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? width : 1
    if (wheelTimer === undefined) wheelStart = Math.round(target)
    target += delta * unit / (width * .28)
    schedule()
    clearTimeout(wheelTimer)
    wheelTimer = window.setTimeout(() => {
      wheelTimer = undefined
      const travel = target - wheelStart
      target = Math.abs(travel) > .12 && Math.abs(travel) < .5
        ? wheelStart + Math.sign(travel) : Math.round(target)
      schedule()
    }, 120)
  }, { passive: false, signal })
  scene.addEventListener('keydown', event => {
    if (event.key === 'Escape') close()
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
    event.preventDefault()
    move(event.key === 'ArrowRight' ? 1 : -1, true)
  }, { signal })

  const observer = new ResizeObserver(render)
  observer.observe(scene)
  render()
  function dispose() {
    stopWheel()
    controller.abort()
    observer.disconnect()
    cancelAnimationFrame(frame)
  }
  return { move, dispose }
}
