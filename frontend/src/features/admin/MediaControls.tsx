import { imageLimit, videoLimit } from './content'

type FieldProps = {
  label: string
  video?: boolean
  multiple?: boolean
  maxBytes?: number
  disabled?: boolean
  onFiles: (files: File[]) => void
}

export function MediaField({ label, video, multiple, maxBytes = video ? videoLimit : imageLimit, disabled, onFiles }: FieldProps) {
  return <label className="work-field admin-media">
    {label}, {video ? 'MP4/MOV' : 'JPG, PNG, WebP'} · до {Math.floor(maxBytes / 1024 ** 2)} МБ
    <span className="work-button text-center" aria-hidden="true">{multiple ? 'Выбрать файлы' : 'Выбрать файл'}</span>
    <input className="sr-only" aria-label={label} type="file" multiple={multiple} disabled={disabled}
      accept={video ? 'video/mp4,video/quicktime,.mov,.mp4' : 'image/jpeg,image/png,image/webp'}
      onChange={event => {
        event.stopPropagation()
        const files = Array.from(event.target.files ?? [])
        event.target.value = ''
        if (files.length) onFiles(files)
      }} />
  </label>
}

export function UploadProgress({ file, progress, cancel }: { file: string; progress: number; cancel: () => void }) {
  return <div role="status" className="admin-upload grid min-w-0 gap-2 wrap-anywhere text-sm">
    <p>{file}: {progress < 100 ? `${progress}%` : 'Обрабатываем файл на сервере…'}</p>
    <progress className="admin-upload-progress h-2 w-full overflow-hidden rounded-full" aria-label="Загрузка файла" value={progress} max={100} />
    <button type="button" className="work-button justify-self-start" onClick={cancel}>Отменить загрузку</button>
  </div>
}
