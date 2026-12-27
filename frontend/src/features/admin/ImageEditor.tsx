import { useEffect, useRef, useState } from 'react'
import { PhotoScale } from './PhotoControls'
import { automatic, type PhotoPosition } from './usePhotoGestures'
import { SitePhotoPreview } from './SitePhotoPreview'
import { previewCopy, type Placement } from './photoPreview'
import { AdminDialog } from './AdminDialog'
import { useAdminImage } from './useAdminImage'
import { imageLimit } from './content'

type Size = { width: number; height: number }
type Crop = PhotoPosition & { rotation: number }
const original: Crop = { ...automatic, rotation: 0 }

// Both previews and the exported file use the same normalized position.
function frameFor(size: Size, crop: Crop) {
  const sideways = crop.rotation % 180 !== 0
  const factor = Math.min(1, 100 / crop.scale)
  return {
    width: Math.max(1, Math.round((sideways ? size.height : size.width) * factor)),
    height: Math.max(1, Math.round((sideways ? size.width : size.height) * factor)),
  }
}

function drawCrop(canvas: HTMLCanvasElement, image: HTMLImageElement, size: Size, crop: Crop, limit = Infinity) {
  const { width, height } = frameFor(size, crop)
  const scale = Math.min(1, limit / Math.max(width, height))
  canvas.width = Math.max(1, Math.round(width * scale))
  canvas.height = Math.max(1, Math.round(height * scale))
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Не удалось создать изображение.')
  ctx.imageSmoothingQuality = 'high'
  ctx.translate(canvas.width * (.5 + crop.x / 100), canvas.height * (.5 + crop.y / 100))
  const zoom = Math.min(1, crop.scale / 100)
  ctx.scale(canvas.width / width * zoom, canvas.height / height * zoom)
  ctx.rotate(crop.rotation * Math.PI / 180)
  ctx.drawImage(image, -size.width / 2, -size.height / 2)
}

async function exportCrop(image: HTMLImageElement, size: Size, crop: Crop, name: string, article: boolean, maxBytes: number) {
  const canvas = document.createElement('canvas')
  drawCrop(canvas, image, size, crop)
  const encode = (type: string, quality?: number) =>
    new Promise<Blob | null>(resolve => canvas.toBlob(resolve, type, quality))
  // Article images are encoded to WebP on the server. Keep the intermediate pixels intact.
  let blob = article ? await encode('image/png') : null
  if (!blob || blob.size > maxBytes) blob = await encode('image/webp', article ? .98 : .95)
  canvas.width = canvas.height = 0
  if (!blob) throw new Error('Не удалось обработать фото. Попробуйте уменьшить размер кадра.')
  const ext = blob.type === 'image/webp' ? 'webp' : 'png'
  return new File([blob], name.replace(/\.[^.]+$/, '') + '.' + ext, { type: blob.type })
}

type EditorProps = {
  placement: Placement
  source: File | string
  originalPath?: string
  title: string
  maxBytes?: number
  confirmLabel?: string
  cancel: () => void
  apply: (file?: File) => void
}

export function ImageEditor({ placement, source, originalPath, title, maxBytes = imageLimit, confirmLabel = 'Применить', cancel, apply }: EditorProps) {
  const image = useRef<HTMLImageElement>(null)
  const originalImage = useAdminImage(originalPath)
  const article = placement.kind === 'article' || placement.kind === 'cover' || placement.kind === 'still'
  const [size, setSize] = useState<Size>()
  const [copy, setCopy] = useState(() => previewCopy(null))
  const [crop, setCrop] = useState(original)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const frame = size && frameFor(size, crop)
  const changed = !!(crop.rotation || crop.x || crop.y || crop.scale !== 100)

  useEffect(() => {
    const element = image.current!
    if (typeof source === 'string') {
      // Only the uploader can access the original. Other editors can still use the site image.
      if (originalPath && !originalImage) return
      element.src = originalImage?.src ?? source
      return
    }
    const url = URL.createObjectURL(source)
    element.src = url
    return () => URL.revokeObjectURL(url)
  }, [source, originalPath, originalImage])

  async function submit() {
    if (!image.current || !size || busy) return
    if (!changed) return apply()
    setBusy(true)
    setError('')
    try {
      const file = await exportCrop(image.current, size, crop,
        typeof source === 'string' ? 'photo' : source.name, article, maxBytes)
      if (file.size > maxBytes) throw new Error('Фото слишком большое. Уменьшите кадр.')
      if (image.current) apply(file)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Не удалось обработать фото.')
      setBusy(false)
    }
  }

  return <AdminDialog help="media" title={title} onCancel={() => { if (!busy) cancel() }}>
    <div className="grid min-w-0 gap-3" onChange={event => event.stopPropagation()}>
      {!size && !error && <p role="status">Открываем фото…</p>}
      {originalImage?.error && <p className="admin-muted text-sm">Оригинал недоступен. Открыта версия с сайта.</p>}
      <img hidden ref={image} alt="" onLoad={({ currentTarget: img }) => {
        if (img.naturalWidth * img.naturalHeight > 40_000_000) setError('Выберите фото до 40 мегапикселей.')
        else {
          setCopy(previewCopy(img.closest('form')))
          setSize({ width: img.naturalWidth, height: img.naturalHeight })
        }
      }} onError={() => setError('Не удалось открыть фото. Выберите JPG, PNG или WebP.')} />
      {size && frame && <fieldset disabled={busy} inert={busy} className="grid min-w-0 gap-3">
        <SitePhotoPreview copy={copy} placement={placement} ratio={frame.width / frame.height}
          position={crop} change={next => setCrop({ ...next, rotation: crop.rotation })}
          paint={canvas => drawCrop(canvas, image.current!, size, crop, 1200)} />
        <PhotoScale scale={crop.scale} change={scale => setCrop({ ...crop, scale })} changed={changed}
          reset={() => { setCrop(original); setError('') }} />
        <button type="button" className="work-button"
          onClick={() => setCrop({ ...crop, rotation: (crop.rotation + 90) % 360, x: -crop.y, y: crop.x })}>
          Повернуть на 90°
        </button>
      </fieldset>}
      {error && <p role="alert">{error}</p>}
      <div className="flex flex-wrap justify-end gap-2">
        <button type="button" className="work-button" disabled={busy} onClick={cancel}>Отмена</button>
        <button type="button" className="work-button admin-action" disabled={!size || busy}
          onClick={() => void submit()}>{busy ? 'Обработка…' : confirmLabel}</button>
      </div>
    </div>
  </AdminDialog>
}

export function EditImageButton({ src, change, maxBytes, placement, originalPath }: {
  originalPath?: string
  placement: Placement
  src: string; change: (file: File) => void; maxBytes?: number
}) {
  const [editing, setEditing] = useState(false)
  return <>
    <button type="button" className="work-button" onClick={() => setEditing(true)}>Редактировать фото</button>
    {editing && <ImageEditor placement={placement} source={src} originalPath={originalPath} maxBytes={maxBytes} title="Редактировать фото"
      cancel={() => setEditing(false)} apply={file => {
        setEditing(false)
        if (file) change(file)
      }} />}
  </>
}
