import { useEffect, useRef, useState } from 'react'
import { imageLimit, uploadWithProgress, videoLimit } from './content'

export function useMediaUpload() {
  const request = useRef<AbortController | null>(null)
  const [progress, setProgress] = useState<{ file: string; progress: number }>()
  useEffect(() => () => request.current?.abort(), [])

  async function upload(file: File, purpose: 'video' | 'portrait' | 'card' | 'price' | 'interior' | 'work' | 'article') {
    const limit = purpose === 'video' ? videoLimit : imageLimit
    if (!file.size || file.size > limit) throw new Error('Размер файла должен быть от 1 байта до ' + limit / 1024 ** 2 + ' МБ.')
    const controller = new AbortController()
    request.current = controller
    const update = (value: number) => setProgress({ file: file.name, progress: value })
    update(0)
    try {
      return await uploadWithProgress(purpose, file, controller.signal, update)
    } finally {
      request.current = null
      setProgress(undefined)
    }
  }

  return { upload, progress, cancel: () => request.current?.abort() }
}
