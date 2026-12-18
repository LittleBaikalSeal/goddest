import { useEffect, useState } from 'react'
import { adminRequest } from './api'

export function useAdminImage(path: string | undefined) {
  const [media, setMedia] = useState<{ path: string; src?: string; error?: string }>()

  useEffect(() => {
    if (!path) return
    const controller = new AbortController()
    let src: string | undefined
    async function load(path: string) {
      try {
        const response = await adminRequest(path, { signal: controller.signal })
        const blob = await response.blob()
        if (controller.signal.aborted) return
        src = URL.createObjectURL(blob)
        setMedia({ path, src })
      } catch {
        if (!controller.signal.aborted) setMedia({ path, error: 'Не удалось открыть фото.' })
      }
    }
    void load(path)
    return () => {
      controller.abort()
      if (src) URL.revokeObjectURL(src)
    }
  }, [path])
  return media?.path === path ? media : undefined
}
