import { useState } from 'react'
import type { Placement } from './photoPreview'
import { ImageEditor } from './ImageEditor'
import { imageLimit, videoLimit } from './content'

type FieldProps = (
  | { video: true; customEditor?: never; placement?: never }
  | { customEditor: true; video?: never; placement?: never }
  | { placement: Placement; video?: boolean; customEditor?: never }
) & {
  label: string
  multiple?: boolean
  maxBytes?: number
  disabled?: boolean
  onFiles: (files: File[]) => void
}

export function MediaField({ label, video, customEditor, placement, multiple, maxBytes = video ? videoLimit : imageLimit, disabled, onFiles }: FieldProps) {
  const [batch, setBatch] = useState<{ files: File[]; index: number }>()
  const [error, setError] = useState('')
  return <>
    <label className="work-field admin-media">
      {label}, {video ? 'MP4/MOV' : 'JPG, PNG, WebP'} · до {Math.floor(maxBytes / 1024 ** 2)} МБ
      <span className="work-button text-center" aria-hidden="true">{multiple ? 'Выбрать файлы' : 'Выбрать файл'}</span>
      <input className="sr-only" aria-label={label} type="file" multiple={multiple} disabled={disabled}
        accept={video ? 'video/mp4,video/quicktime,.mov,.mp4' : 'image/jpeg,image/png,image/webp'}
        onChange={event => {
          event.stopPropagation()
          const files = Array.from(event.target.files ?? [])
          event.target.value = ''
          if (!files.length) return
          if (video || customEditor) return onFiles(files)
          setError('')
          if (files.some(file => !file.size || file.size > maxBytes || !/^image\/(jpeg|png|webp)$/.test(file.type))) {
            setError(`Выберите JPG, PNG или WebP до ${Math.floor(maxBytes / 1024 ** 2)} МБ.`)
            return
          }
          setBatch({ files, index: 0 })
        }} />
    </label>
    {error && <p role="alert">{error}</p>}
    {batch && placement && <ImageEditor
      placement={placement.kind === 'review' ? {
        ...placement, count: placement.count + batch.files.length, index: placement.count + batch.index,
      } : placement} key={batch.index} source={batch.files[batch.index]} maxBytes={maxBytes}
      title={batch.files.length === 1 ? 'Предпросмотр фото' : `Фото ${batch.index + 1} из ${batch.files.length}`}
      confirmLabel={batch.index + 1 < batch.files.length ? 'Далее' : 'Применить'}
      cancel={() => setBatch(undefined)}
      apply={file => {
        const { files, index } = batch
        const ready = file ? files.map((item, i) => i === index ? file : item) : files
        if (index + 1 < files.length) setBatch({ files: ready, index: index + 1 })
        else {
          setBatch(undefined)
          onFiles(ready)
        }
      }} />}
  </>
}

export function UploadProgress({ file, progress, cancel }: { file: string; progress: number; cancel: () => void }) {
  return <div role="status" className="admin-upload grid min-w-0 gap-2 wrap-anywhere text-sm">
    <p>{file}: {progress < 100 ? `${progress}%` : 'Обрабатываем файл на сервере…'}</p>
    <progress className="admin-upload-progress h-2 w-full overflow-hidden rounded-full" aria-label="Загрузка файла" value={progress} max={100} />
    <button type="button" className="work-button justify-self-start" onClick={cancel}>Отменить загрузку</button>
  </div>
}
