import { useEffect, useRef, useState, type ReactNode } from 'react'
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

export function SpecialistCarousel({ home = false, profiles, reviews }: {
  home?: boolean; profiles: SpecialistProfile[]; reviews?: (id: string) => ReactNode
}) {
  const desktop = useDesktop()
  const mobile = !desktop
  const paired = home && !mobile
  const count = profiles.length
  const stage = useRef<HTMLDivElement>(null)
  const requested = useRef(0)
  const [{ index, previous }, setSlide] = useState<{ index: number; previous?: number }>({ index: 0 })

  useEffect(() => {
    if (count < 2 || !stage.current) return
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return
      observer.disconnect()
      void prepare(profiles,index + (paired ? 2 : 1))
      void prepare(profiles,index - 1)
    }, { rootMargin: '400px' })
    observer.observe(stage.current)
    return () => observer.disconnect()
  }, [profiles, count, paired, index])

  async function step(direction: -1 | 1) {
    const target = (requested.current + direction + count) % count
    requested.current = target
    await Promise.all([prepare(profiles,target), paired && prepare(profiles,target + 1)])
    if (requested.current !== target) return
    setSlide(current => current.index === target ? current : {
      index: target,
      previous: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? undefined : current.index,
    })
  }
  useTrackpadSwipe(stage, step, count > 1)

  if (!count) return null
  const profile = at(profiles,index)

  return <SpecialistStage mobile={mobile} showcase={!home} desktopHome={home && desktop} stage={stage} profile={profile} next={paired && count > 1 ? at(profiles,index + 1) : undefined}
    reviews={profile.id && reviews?.(profile.id)}
    advance={count > 1 ? step : undefined}
    outgoing={previous === undefined ? undefined : {
      profile: at(profiles,previous), next: paired ? at(profiles,previous + 1) : undefined,
      finish: () => setSlide(current => current.index === index ? { index } : current),
    }} />
}
