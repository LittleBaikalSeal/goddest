import { useEffect, useRef, useState } from 'react'
import { useTrackpadSwipe } from '../../../shared/hooks/useTrackpadSwipe'
import { specialistProfiles } from '../profiles'
import { SpecialistStage } from './SpecialistStage'

const count = specialistProfiles.length
const at = (index: number) => specialistProfiles[(index + count) % count]

async function prepare(index: number) {
  const image = new Image()
  image.src = at(index).photo
  // Let the browser render normally if decoding is interrupted.
  await image.decode().catch(() => undefined)
}

export function SpecialistCarousel({ home = false }: { home?: boolean }) {
  const stage = useRef<HTMLDivElement>(null)
  const requested = useRef(0)
  const [{ index, previous }, setSlide] = useState<{ index: number; previous?: number }>({ index: 0 })

  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return
      observer.disconnect()
      void prepare(index + (home ? 2 : 1))
      void prepare(index - 1)
    }, { rootMargin: '400px' })
    observer.observe(stage.current!)
    return () => observer.disconnect()
  }, [home, index])

  async function step(direction: -1 | 1) {
    const target = (requested.current + direction + count) % count
    requested.current = target
    await Promise.all([prepare(target), home && prepare(target + 1)])
    if (requested.current !== target) return
    setSlide(current => current.index === target ? current : {
      index: target,
      previous: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? undefined : current.index,
    })
  }
  useTrackpadSwipe(stage, step)

  return <SpecialistStage stage={stage} profile={at(index)} next={home ? at(index + 1) : undefined}
    advance={step}
    outgoing={previous === undefined ? undefined : {
      profile: at(previous), next: home ? at(previous + 1) : undefined,
      finish: () => setSlide(current => current.index === index ? { index } : current),
    }} />
}
