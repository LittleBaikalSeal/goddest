import { useState } from 'react'
import { vkVideo } from '../../../../shared/vk-video.mjs'
import { VideoDialog } from '../../shared/ui/VideoDialog'
import type { Section } from '../articles'
import { adminRequest } from './api'
import { states } from './content'
import { MediaField, UploadProgress } from './MediaControls'
import { useMediaUpload } from './useMediaUpload'

type Clip = Extract<Section['blocks'][number], { kind: 'video' }>
export type ClipOption = { id: string; title: string; status: keyof typeof states; assetId: string | null; vk: string | null }

export function ArticleClip({ value, change, setBusy, videos }: {
  videos: ClipOption[]
  value: Clip; change: (next: Clip) => void; setBusy: (busy: boolean) => void
}) {
  const [error,setError] = useState('')
  const [preview,setPreview] = useState('')
  const { upload,progress,cancel } = useMediaUpload()
  const selected = videos.find(v => v.id === value.videoId)
  const asset = value.assetId ?? selected?.assetId
  const vk = vkVideo(value.vk ?? selected?.vk ?? '')

  async function run(action: () => Promise<void>) {
    setError('')
    setBusy(true)
    try { await action() }
    catch (e) { setError(e instanceof Error ? e.message : 'Не удалось открыть видео.') }
    finally { setBusy(false) }
  }
  return <div className="grid min-w-0 gap-2 border-t border-[var(--admin-border)] pt-3">
    <label className="work-field">Видео из медиатеки
      <select value={value.videoId ?? ''} onChange={e => change(e.target.value
        ? {kind:'video',videoId:e.target.value} : {kind:'video',vk:''})}>
        <option value="">Выберите видео, загрузите файл или укажите ссылку</option>
        {videos.map((v,i) => <option key={v.id} value={v.id}>{i+1}. {v.title} · {v.vk ? 'VK' : 'MP4'} · {states[v.status]}</option>)}
      </select>
    </label>
    <MediaField label={asset || vk ? 'Заменить ролик' : 'Загрузить ролик'} video
      onFiles={([file]) => void run(async () => {
        const { assetId } = await upload(file,'video')
        change({kind:'video',assetId})
      })} />
    {progress && <UploadProgress {...progress} cancel={cancel} />}
    <label className="work-field">Ссылка VK Видео
      <input type="url" maxLength={512} required={!value.videoId && !value.assetId}
        placeholder="https://vkvideo.ru/video…" value={value.vk ?? selected?.vk ?? ''}
        onChange={e => change({kind:'video',vk:e.target.value.trim()})} />
    </label>
    {value.vk && !vk && <p role="alert">Укажите публичную ссылку VK Видео.</p>}
    {error && <p role="alert">{error}</p>}
    {(asset || vk) && <button type="button" className="work-button" onClick={() => void run(async () => {
      if (vk) return setPreview(vk)
      const res = await adminRequest('/v1/media/'+asset+'/access',{method:'POST'})
      setPreview((await res.json()).url)
    })}>Предпросмотр видео</button>}
    {preview && <VideoDialog title="Предпросмотр видео" src={preview} onClose={() => setPreview('')} />}
  </div>
}
