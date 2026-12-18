import { useAdminImage } from '../useAdminImage'

function Thumbnail({ id, number }: { id: string; number: number }) {
  const image = useAdminImage('/v1/media/' + id + '/image')
  if (!image?.src) return <span>{image?.error ?? 'Загрузка…'}</span>
  return <img src={image.src} alt={'Фото интерьера ' + number} className="size-16 shrink-0 rounded-xl object-cover" />
}

export function Gallery({ ids, change, upload }: {
  ids: string[]
  change: (ids: string[]) => void
  upload: (files: File[]) => void
}) {
  function move(index: number, target: number) {
    const next = [...ids]
    next.splice(target, 0, ...next.splice(index, 1))
    change(next)
  }
  return <div className="grid min-w-0 gap-3">
    <h3 className="font-medium">Фотографии интерьера</h3>
    {ids.length > 0 && <p className="admin-muted text-sm">Первое фото будет в центре карусели.</p>}
    {ids.map((id, i) => <div key={id} className="flex flex-wrap items-center gap-2">
      <Thumbnail id={id} number={i + 1} />
      <button className="work-button" type="button" disabled={!i} aria-label={`Фото ${i+1} выше`} onClick={() => move(i, i-1)}>↑</button>
      <button className="work-button" type="button" disabled={i === ids.length - 1} aria-label={`Фото ${i+1} ниже`} onClick={() => move(i, i+1)}>↓</button>
      <button className="work-button work-danger" type="button" aria-label={`Убрать фото ${i+1}`}
        onClick={() => change(ids.filter(item => item !== id))}>Убрать</button>
    </div>)}
    <label className="work-field">Добавить фотографии
      <input className="work-file" type="file" multiple accept="image/jpeg,image/png,image/webp" onChange={event => {
        const files = Array.from(event.target.files ?? [])
        event.target.value = ''
        if (files.length) upload(files)
      }} />
    </label>
  </div>
}
