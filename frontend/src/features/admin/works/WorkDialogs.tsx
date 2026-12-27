import { AdminDialog } from '../AdminDialog'
import { BeforeAfterSlider } from '../../works'
import { useWorkMedia, type Draft } from './api'

export function WorkPreview({ draft, publish, busy, onClose, onPublish }: {
  draft: Draft
  publish: boolean
  busy: boolean
  onClose: () => void
  onPublish: () => void
}) {
  const before = useWorkMedia(draft.before?.asset.id, 'work-preview')
  const after = useWorkMedia(draft.after?.asset.id, 'work-preview')
  const error = before?.error || after?.error
  const ready = draft.before && draft.after && before?.src && after?.src
  const valid = draft.title.trim() && draft.serviceIds.length > 0 && draft.categoryId &&
    Number.isInteger(draft.position) && draft.position >= 0 && draft.position <= 99999

  return (
    <AdminDialog help="works" title="Предпросмотр публикации" onCancel={onClose}>
      {ready && draft.before && draft.after && before?.src && after?.src ? (
        <BeforeAfterSlider
          before={{ ...draft.before.asset, transform: draft.before.transform, src: before.src }}
          after={{ ...draft.after.asset, transform: draft.after.transform, src: after.src }}
          title={draft.service.trim() || draft.title.trim() || 'Работа'}
        />
      ) : <p role={error ? 'alert' : 'status'}>{error || 'Загружаем предпросмотр…'}</p>}
      {publish && !valid && <p role="alert">Укажите название, услугу, категорию и корректный порядок показа.</p>}
      <div className="flex flex-wrap gap-2">
        <button type="button" className="work-button" disabled={busy} onClick={onClose}>Закрыть</button>
        {publish && (
          <button type="button" className="work-button admin-action" disabled={busy || !ready || !valid}
            onClick={onPublish}>
            {draft.status === 'published' ? 'Сохранить опубликованную работу' : 'Подтвердить публикацию'}
          </button>
        )}
      </div>
    </AdminDialog>
  )
}
