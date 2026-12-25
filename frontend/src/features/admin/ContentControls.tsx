import type { Placement } from './photoPreview'
import { EditImageButton } from './ImageEditor'
import type { ReactNode } from 'react'
import { useConfirmation } from './useConfirmation'
import { MediaField } from './MediaControls'
import { useAdminImage } from './useAdminImage'
import type { Version } from './content'

export function AdminItem({ title, description, edit, children }: {
  title: string
  description: string
  edit: () => void
  children?: ReactNode
}) {
  return <article className="admin-item grid gap-2">
    <h2>{title}</h2>
    <p className="admin-muted">{description}</p>
    <div className="flex flex-wrap items-center justify-between gap-2">
      <button className="work-button" onClick={edit}>Редактировать</button>
      {children}
    </div>
  </article>
}

export function Arrows({ label, count, index, move }: { label: string; count: number; index: number; move: (target: number) => void }) {
  return (
    <div className="flex gap-1">
      {[-1, 1].map((step) => (
        <button
          type="button"
          className="work-button min-w-11"
          key={step}
          aria-label={label + (step < 0 ? ' выше' : ' ниже')}
          disabled={index + step < 0 || index + step >= count}
          onClick={() => move(index + step)}
        >
          {step < 0 ? '↑' : '↓'}
        </button>
      ))}
    </div>
  )
}

export function Actions({
  saved,
  dirty,
  publish,
  remove,
}: {
  saved?: Pick<Version, 'title' | 'status'>
  dirty: boolean
  publish: () => void
  remove?: () => void
}) {
  const confirm = useConfirmation()
  const published = saved?.status === 'published'
  return <div className="admin-actions">
    <button type="submit" className="work-button admin-action" disabled={!dirty}>Сохранить</button>
    {saved && !published && <button className="work-button" type="button" disabled={dirty} onClick={publish}>
      Опубликовать
    </button>}
    {saved && (remove || published) && <details className="admin-fold">
      <summary>Другие действия</summary>
      <div>
        {published && <button className="work-button" type="button" disabled={dirty} onClick={() => confirm({
          title: 'Снять «' + saved.title + '» с публикации?', label: 'Снять с публикации', accept: publish,
        })}>Снять с публикации</button>}
        {remove && <button type="button" disabled={dirty} className="work-button work-danger"
          onClick={() => confirm({ title: 'Удалить «' + saved.title + '»?', accept: remove })}>
          Удалить
        </button>}
      </div>
    </details>}
  </div>
}

export function Photo({ label, id, change, placement, source, preview }: {
  placement: Placement
  label: string
  id: string | null
  change: (file?: File) => void
  source?: string
  preview?: (src: string | null) => ReactNode
}) {
  const image = useAdminImage(id && !source ? '/v1/media/' + id + '/image' : undefined)
  const src = source ?? image?.src
  return (
    <div className="grid gap-2">
      <MediaField placement={placement} label={label} onFiles={([file]) => change(file)} />
      {src && <img className="max-h-44 max-w-full rounded-xl" src={src} alt={label} />}
      {src && <EditImageButton placement={placement} src={src} change={change} />}
      {image?.error && <p role="alert">{image.error}</p>}
      {id && (
        <button className="work-button" type="button" onClick={() => change()}>
          Убрать фото
        </button>
      )}
      {preview && (id && !src && !image?.error
        ? <small role="status">Загружаем фото…</small>
        : preview(src ?? null))}
    </div>
  )
}
