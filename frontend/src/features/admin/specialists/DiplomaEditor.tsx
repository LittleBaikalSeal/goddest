import { Arrows } from '../ContentControls'
import { useAdminImage } from '../useAdminImage'

function DiplomaPreview({ id, number }: { id: string; number: number }) {
  const image = useAdminImage('/v1/media/' + id + '/image')
  if (image?.error) return <p role="alert">{image.error}</p>
  if (!image?.src) return <p role="status">Загружаем диплом…</p>
  return <a href={image.src} target="_blank" rel="noreferrer">
    <img className="max-h-48" src={image.src} alt={'Диплом ' + number} />
  </a>
}

export function DiplomaEditor({ ids, onChange }: { ids: string[]; onChange: (ids: string[]) => void }) {
  function move(index: number, target: number) {
    const reordered = [...ids]
    const [id] = reordered.splice(index, 1)
    reordered.splice(target, 0, id)
    onChange(reordered)
  }
  if (!ids.length) return null
  return <ol aria-label="Загруженные дипломы" className="grid gap-4">
    {ids.map((id, index) => <li key={id} className="grid gap-2">
      <DiplomaPreview id={id} number={index + 1} />
      <div className="flex flex-wrap gap-2">
        <Arrows label={`Диплом ${index + 1}`} index={index} count={ids.length} move={target => move(index, target)} />
        <button type="button" className="work-button" onClick={() => onChange(ids.filter(value => value !== id))}>
          Отвязать диплом
        </button>
      </div>
    </li>)}
  </ol>
}
