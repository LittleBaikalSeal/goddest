import { useState } from 'react'
import { createPortal } from 'react-dom'
import { AdminDialog } from './AdminDialog'
import { vkVideo } from '../../../../shared/vk-video.mjs'
import { VideoDialog } from '../../shared/ui/VideoDialog'
import { adminRequest } from './api'
import { states, videoLimit } from './content'
import { MediaField, UploadProgress } from './MediaControls'
import { useAdminImage } from './useAdminImage'
import { useMediaUpload } from './useMediaUpload'
import { useVideoJobs } from './useVideoJobs'

export type Source = { assetId?: string; vk?: string; coverId?: string | null; videoId?: string }
export type ClipOption = {
  id: string; title: string; status: keyof typeof states
  assetId: string | null; vk: string | null; coverId: string | null
}

type Props = {
  editor: string
  value: Source
  change: (source: Source) => void
  setBusy: (busy: boolean) => void
  library?: ClipOption[]
  maxBytes?: number
  remove?: () => void
  recoverOnly?: boolean
  poster?: 'still' | 'pageVideo'
}

const phases = {
  queued: 'В очереди на обработку', processing: 'Обработка видео',
  ready: 'Видео готово', failed: 'Ошибка обработки',
}

export function VideoEditor({ editor, value, change, setBusy, library, maxBytes = videoLimit, remove, recoverOnly, poster = 'still' }: Props) {
  const [mode, setMode] = useState<'vk' | 'file'>()
  const [preview, setPreview] = useState('')
  const [error, setError] = useState('')
  const { upload, progress, cancel } = useMediaUpload()
  const { jobs, reload } = useVideoJobs(editor)
  const selected = library?.find(v => v.id === value.videoId)
  const asset = value.assetId ?? selected?.assetId
  const link = value.vk ?? selected?.vk ?? ''
  const vk = vkVideo(link)
  const cover = value.coverId ?? selected?.coverId
  const image = useAdminImage(cover ? '/v1/media/' + cover + '/image' : undefined)
  const pending = jobs?.items.filter(j => j.assetId !== asset)
  const file = (mode ?? (asset || (!link && pending?.length) ? 'file' : 'vk')) === 'file'
  const active = !!(vk || asset)

  async function run(action: () => Promise<void>) {
    setError('')
    setBusy(true)
    try { await action() }
    catch (e) { setError(e instanceof Error ? e.message : 'Не удалось выполнить действие с видео. Попробуйте ещё раз.') }
    finally { setBusy(false) }
  }
  function play(id: string) {
    void run(async () => {
      const response = await adminRequest('/v1/media/' + id + '/access', { method:'POST' })
      setPreview((await response.json()).url)
    })
  }
  function replace(next: Source) {
    setMode(undefined)
    setError('')
    change({ ...next, coverId: value.coverId })
  }
  return <div className="grid min-w-0 gap-3" data-video-editor="">
    {!recoverOnly && <>
      <div role="group" aria-label="Источник видео" className="grid grid-cols-2 gap-2">
        <button type="button" className={'work-button' + (!file ? ' admin-action' : '')}
          aria-pressed={!file} onClick={() => setMode('vk')}>Ссылка VK Видео</button>
        <button type="button" className={'work-button' + (file ? ' admin-action' : '')}
          aria-pressed={file} onClick={() => setMode('file')}>Загрузить с устройства</button>
      </div>
      <p className="admin-muted text-sm">Рекомендуем ссылку VK Видео. Так вы быстрее опубликуете ролик.</p>
      {file ? <MediaField label={active ? 'Заменить видео' : 'Выбрать видео'} video maxBytes={maxBytes}
        onFiles={([input]) => void run(async () => {
          if (input.size > maxBytes) throw new Error('Видео слишком большое. Выберите файл меньшего размера.')
          await upload(input, editor.startsWith('review:') ? 'review-video' : 'video', editor)
          reload()
        })} /> :
        <label className="work-field">Ссылка VK Видео
          <input type="url" maxLength={512} placeholder="https://vkvideo.ru/video…" value={link}
            onChange={event => replace({ vk: event.target.value.trim() })} />
        </label>}
      {value.videoId && !selected && <p role="status">Загружаем данные видео…</p>}
      {link && !vk && <p role="alert">Вставьте ссылку на ролик VK Видео, доступный всем.</p>}
      {library && <label className="work-field">Видео из медиатеки
        <select value={value.videoId ?? ''} onChange={event => {
          setMode(undefined)
          change(event.target.value ? { videoId: event.target.value } : {})
        }}>
          <option value="">Выбрать существующее видео</option>
          {library.map((v,i) => <option key={v.id} value={v.id}>{i+1}. {v.title} · {v.vk ? 'VK' : 'MP4'} · {states[v.status]}</option>)}
        </select>
      </label>}
    </>}
    {progress && createPortal(<AdminDialog help="media" title="Загрузка файла" onCancel={cancel}>
      <UploadProgress {...progress} cancel={cancel} />
    </AdminDialog>, document.querySelector('.admin') ?? document.body)}
    {jobs?.error && <button type="button" className="work-button" onClick={reload}>{jobs.error} Повторить</button>}
    {pending?.map(job => <div key={job.assetId} className="grid gap-2 border-t border-[var(--admin-border)] pt-2">
      <p role="status">{phases[job.phase]} · {new Date(job.createdAt).toLocaleString('ru-RU')}</p>
      {job.errorCode === 'VIDEO_DISK_FULL' && <p role="alert">Недостаточно места. Обратитесь к владельцу.</p>}
      {job.phase === 'queued' && job.errorCode && <small>Повторим обработку автоматически.</small>}
      {job.phase === 'failed' && <button type="button" className="work-button" onClick={() => void run(async () => {
        await adminRequest('/v1/media/' + job.assetId + '/retry', { method:'POST', headers: { 'If-Match': '"' + job.revision + '"' } })
        reload()
      })}>Повторить обработку</button>}
      {job.phase === 'ready' && <>
        <button type="button" className="work-button" onClick={() => play(job.assetId)}>Посмотреть ролик</button>
        <button type="button" className="work-button admin-action"
          onClick={() => replace({ assetId: job.assetId })}>{recoverOnly ? 'Добавить как новое видео' : 'Использовать видео'}</button>
      </>}
    </div>)}
    {!recoverOnly && !!pending?.length && <small className="admin-muted">После обработки нажмите «Использовать видео» и сохраните изменения. До этого публикация не изменится.</small>}
    {active && <>
      {asset && <p role="status">{pending?.length ? 'Текущее видео' : 'Видео готово'}</p>}
      <button type="button" className="work-button" onClick={() => vk ? setPreview(vk) : play(asset!)}>Предпросмотр видео</button>
      {image?.src && <img className={poster === 'pageVideo' ? 'mx-auto aspect-2/3 w-[min(100%,30dvh)] rounded-3xl object-cover' : 'review-admin-photo'}
        src={image.src} alt="Обложка видео" />}
      <MediaField placement={{kind:poster}} label={cover ? 'Заменить обложку видео' : 'Обложка видео'}
        onFiles={([input]) => void run(async () => change({ ...value, coverId: (await upload(input,'article')).assetId }))} />
      {value.coverId && <button type="button" className="work-button"
        onClick={() => change({ ...value, coverId:null })}>Убрать обложку</button>}
    </>}
    {(remove || active || link || value.videoId) && <button type="button" className="work-button work-danger"
      onClick={() => { setMode(undefined); if (remove) remove(); else change({}) }}>Убрать видео</button>}
    {(error || image?.error) && <p role="alert">{error || image?.error}</p>}
    {preview && <VideoDialog title="Предпросмотр видео" src={preview} onClose={() => setPreview('')} />}
  </div>
}

// A newly added slot may not exist in the last saved publication after closing the Mini App.
// Never insert a recovered file automatically or overwrite a different slot.
export function RecoveredVideos({ editor, setBusy, occupied, append }: {
  editor: string
  setBusy: Props['setBusy']
  occupied: (position: number[], id: string) => boolean
  append: (position: number[], source: Source) => void
}) {
  const { jobs, reload } = useVideoJobs(editor)
  const missing = new Map<string, number[]>()
  for (const job of jobs?.items ?? []) {
    const position = job.editor.split(':').slice(2).map(Number)
    if (position.length && !occupied(position,job.assetId)) missing.set(job.editor,position)
  }
  if (jobs?.error) return <button type="button" className="work-button" onClick={reload}>{jobs.error} Повторить</button>
  if (!missing.size) return null
  return <div className="grid gap-2">
    <h3>Загрузки из несохранённых блоков</h3>
    {Array.from(missing, ([key,position]) => <VideoEditor key={key} editor={key} value={{}}
      setBusy={setBusy} recoverOnly change={source => append(position,source)} />)}
  </div>
}
