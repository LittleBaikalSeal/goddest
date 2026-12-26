import { useState } from 'react'
import type { Section } from '../articles'
import { MediaField, UploadProgress } from './MediaControls'
import { useAdminImage } from './useAdminImage'
import { useMediaUpload } from './useMediaUpload'

type ImageBlock = Extract<Section['blocks'][number], { kind: 'image' }>

export function ArticleImage({ value, change, setBusy }: {
  value: ImageBlock; change: (next: ImageBlock) => void; setBusy: (busy: boolean) => void
}) {
  const { upload, progress, cancel } = useMediaUpload()
  const image = useAdminImage(value.imageId ? '/v1/media/' + value.imageId + '/image' : undefined)
  const [error,setError] = useState('')
  async function replace(file: File) {
    setError('')
    setBusy(true)
    try { change({...value,imageId:(await upload(file,'article')).assetId}) }
    catch (e) { setError(e instanceof Error ? e.message : 'Не удалось загрузить фото.') }
    finally { setBusy(false) }
  }
  return <>
    <MediaField label="Изображение раздела" placement={{kind:'still'}} onFiles={([file]) => void replace(file)} />
    {progress && <UploadProgress {...progress} cancel={cancel} />}
    {(error || image?.error) && <p role="alert">{error || image?.error}</p>}
    {image?.src && <img className="max-h-56" src={image.src} alt={value.alt} />}
    <label className="work-field">Описание изображения
      <input required value={value.alt} maxLength={500} onChange={e => change({...value,alt:e.target.value})} />
    </label>
  </>
}
