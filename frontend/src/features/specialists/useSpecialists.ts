import { vkVideo } from '../../../../shared/vk-video.mjs'
import { useEffect, useState } from 'react'
import { fetchList } from '../../shared/api/fetchList'
import { isRecord, isText } from '../../shared/api/validation'
import type { SpecialistProfile } from './profiles'

type PublicProfile = Omit<SpecialistProfile,'photo'|'video'> & { id: string; portrait: string; video: string | null }

function valid(p: unknown): p is PublicProfile {
  return isRecord(p) && isText(p.id) && isText(p.surname) && isText(p.given)
    && isText(p.portrait) && p.portrait.startsWith('/api/v1/media/specialists/')
    && (p.videoCover == null || (isText(p.videoCover) && p.videoCover.startsWith('/api/v1/media/specialists/')))
    && (p.video === null || !!vkVideo(p.video) || (isText(p.video) && p.video.startsWith('/api/v1/media/videos/')))
    && (p.diplomas === undefined || (Array.isArray(p.diplomas)
      && p.diplomas.every(src => isText(src) && src.startsWith('/api/v1/media/specialists/'))))
    && (p.practiceStartYear == null || Number.isInteger(p.practiceStartYear))
    && (p.approximateStart === undefined || typeof p.approximateStart === 'boolean')
    && (p.isDoctor === undefined || typeof p.isDoctor === 'boolean')
    && Array.isArray(p.tags) && p.tags.every(isText) && typeof p.description === 'string'
    && typeof p.portraitWidth === 'number' && typeof p.faceCenter === 'number'
}

function profile({ portrait, video, ...person }: PublicProfile) {
  return { ...person, photo: portrait, video: video ?? undefined }
}

export async function getSpecialist(id: string) {
  const response = await fetch('/api/v1/specialists/' + encodeURIComponent(id), {
    signal: AbortSignal.timeout(10_000), cache: 'no-store',
  })
  if (response.status === 404) return
  if (!response.ok) throw new Error('Не удалось загрузить специалиста.')
  const item: unknown = await response.json()
  if (!valid(item) || item.id !== id) throw new Error('Некорректная карточка специалиста.')
  return profile(item)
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
        if (!signal.aborted) setProfiles(items.map(profile))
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
