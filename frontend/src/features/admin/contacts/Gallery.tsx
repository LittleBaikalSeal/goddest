import { EditImageButton } from '../ImageEditor'
import { Arrows } from '../ContentControls'
import { MediaField } from '../MediaControls'
import { useAdminImage } from '../useAdminImage'

function Thumbnail({ id, number, change }: { id: string; number: number; change: (file: File) => void }) {
  const image = useAdminImage('/v1/media/' + id + '/image')
  if (!image?.src) return <span role={image?.error ? 'alert' : 'status'}>{image?.error ?? 'Загрузка…'}</span>
  return <>
    <img src={image.src} alt={'Фото интерьера ' + number} className="size-16 shrink-0 rounded-xl object-cover" />
    <EditImageButton placement={{ kind: 'room' }} src={image.src} change={change} />
  </>
}

export function Gallery({ ids, change, upload }: {
  ids: string[]
  change: (ids: string[]) => void
  upload: (files: File[], replace?: number) => void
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
      <Thumbnail id={id} number={i + 1} change={file => upload([file], i)} />
      <Arrows label={`Фото ${i+1}`} index={i} count={ids.length} move={target => move(i, target)} />
      <button className="work-button work-danger" type="button" aria-label={`Убрать фото ${i+1}`}
        onClick={() => change(ids.filter(item => item !== id))}>Убрать</button>
    </div>)}
    <MediaField placement={{ kind: 'room' }} label="Добавить фотографии" multiple onFiles={upload} />
  </div>
}
