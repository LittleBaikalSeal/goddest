import { useEffect, useState } from 'react'
import { list } from './content'

type Job = {
  editor: string
  assetId: string
  revision: string
  phase: 'queued' | 'processing' | 'failed' | 'ready'
  createdAt: string
  errorCode?: string
}

// Scope is only a way to find the upload again. The API also checks the uploader's identity.
export function useVideoJobs(editor: string) {
  const [attempt, setAttempt] = useState(0)
  const [result, setResult] = useState<{ editor: string; items: Job[]; error?: string }>()
  useEffect(() => {
    const controller = new AbortController()
    let timer: number | undefined
    async function refresh() {
      try {
        const items = await list<Job>('media/video-jobs?editor=' + encodeURIComponent(editor), controller.signal)
        if (controller.signal.aborted) return
        setResult({ editor, items })
        if (items.some(j => j.phase === 'queued' || j.phase === 'processing')) timer = window.setTimeout(refresh, 2000)
      } catch {
        if (!controller.signal.aborted) setResult({ editor, items: [], error: 'Не удалось проверить обработку видео.' })
      }
    }
    void refresh()
    return () => { controller.abort(); window.clearTimeout(timer) }
  }, [editor, attempt])
  return { jobs: result?.editor === editor ? result : undefined, reload: () => setAttempt(n => n + 1) }
}
