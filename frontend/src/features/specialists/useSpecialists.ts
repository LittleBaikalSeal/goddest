import { useEffect, useState } from 'react'
import { fetchList } from '../../shared/api/fetchList'
import { isRecord, isText } from '../../shared/api/validation'
import type { SpecialistProfile } from './profiles'

type PublicProfile = Omit<SpecialistProfile,'photo'|'video'> & { id: string; portrait: string; video: string | null }

function valid(p: unknown): p is PublicProfile {
  return isRecord(p) && isText(p.id) && isText(p.surname) && isText(p.given)
    && isText(p.portrait) && p.portrait.startsWith('/api/v1/media/specialists/')
    && (p.video === null || (isText(p.video) && p.video.startsWith('/api/v1/media/videos/')))
    && Array.isArray(p.tags) && p.tags.every(isText) && typeof p.description === 'string'
    && typeof p.portraitWidth === 'number' && typeof p.faceCenter === 'number'
}

export function useSpecialists() {
  const [profiles, setProfiles] = useState<(SpecialistProfile & { id: string })[]>([])
  useEffect(() => {
    let pending: AbortController | undefined
    async function refresh() {
      if (document.hidden) return
      pending?.abort()
      pending = new AbortController()
      const { signal } = pending
      try {
        const items = await fetchList('/api/v1/specialists',signal,valid)
        if (!signal.aborted) setProfiles(items.map(({portrait,video,...p}) => ({...p,photo:portrait,video:video ?? undefined})))
      } catch { /* Retain the last successful list while offline. */ }
    }
    void refresh()
    document.addEventListener('visibilitychange',refresh)
    return () => {
      pending?.abort()
      document.removeEventListener('visibilitychange',refresh)
    }
  },[])
  return profiles
}
