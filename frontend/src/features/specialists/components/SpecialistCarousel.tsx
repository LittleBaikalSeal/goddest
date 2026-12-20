import { useEffect, useRef, useState } from 'react'
import { useTrackpadSwipe } from '../../../shared/hooks/useTrackpadSwipe'
import { useDesktop } from '../../../shared/hooks/useDesktop'
import type { SpecialistProfile } from '../profiles'
import { SpecialistStage } from './SpecialistStage'

function at(profiles: SpecialistProfile[], index: number) {
  return profiles[(index + profiles.length) % profiles.length]
}

async function prepare(profiles: SpecialistProfile[], index: number) {
  const image = new Image()
  image.src = at(profiles,index).photo
  // Let the browser render normally if decoding is interrupted.
  await image.decode().catch(() => undefined)
}

export function SpecialistCarousel({ home = false, profiles }: { home?: boolean; profiles: SpecialistProfile[] }) {
  const desktop = useDesktop()
  const count = profiles.length
  const stage = useRef<HTMLDivElement>(null)
  const requested = useRef(0)
  const [{ index, previous }, setSlide] = useState<{ index: number; previous?: number }>({ index: 0 })

  useEffect(() => {
    if (count < 2 || !stage.current) return
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return
      observer.disconnect()
      void prepare(profiles,index + (home ? 2 : 1))
      void prepare(profiles,index - 1)
    }, { rootMargin: '400px' })
    observer.observe(stage.current)
    return () => observer.disconnect()
  }, [profiles, count, home, index])

  async function step(direction: -1 | 1) {
    const target = (requested.current + direction + count) % count
    requested.current = target
    await Promise.all([prepare(profiles,target), home && prepare(profiles,target + 1)])
    if (requested.current !== target) return
    setSlide(current => current.index === target ? current : {
      index: target,
      previous: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? undefined : current.index,
    })
  }
  useTrackpadSwipe(stage, step, count > 1)

  if (!count) return null
  if (count === 1) return <SpecialistStage showcase={!home} desktopHome={home && desktop} stage={stage} profile={profiles[0]} />

  return <SpecialistStage showcase={!home} desktopHome={home && desktop} stage={stage} profile={at(profiles,index)} next={home ? at(profiles,index + 1) : undefined}
    advance={step}
    outgoing={previous === undefined ? undefined : {
      profile: at(profiles,previous), next: home ? at(profiles,previous + 1) : undefined,
      finish: () => setSlide(current => current.index === index ? { index } : current),
    }} />
}
