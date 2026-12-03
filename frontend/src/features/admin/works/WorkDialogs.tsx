import { useEffect, useRef, type ReactNode } from 'react'
import { BeforeAfterSlider } from '../../works'
import { useWorkMedia, type Draft } from './api'

export function WorkDialog({ title, children, onCancel }: { title: string; children: ReactNode; onCancel: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const element = dialog.current
    element?.showModal()
    return () => element?.close()
  }, [])

  return (
    <dialog
      ref={dialog}
      aria-labelledby="work-dialog-title"
      className="work-dialog admin-card m-auto max-h-[85dvh] w-[calc(100%-2rem)] max-w-xl overflow-auto rounded-3xl p-4 sm:p-6"
      onCancel={(event) => {
        event.preventDefault()
        onCancel()
      }}
    >
      <h2 id="work-dialog-title" className="text-xl font-medium">{title}</h2>
      <div className="mt-4 space-y-4">{children}</div>
    </dialog>
  )
}

export function WorkPreview({ draft, publish, busy, onClose, onPublish }: {
  draft: Draft
  publish: boolean
  busy: boolean
  onClose: () => void
  onPublish: () => void
}) {
  const before = useWorkMedia(draft.id, draft.before?.asset.id, 'preview')
  const after = useWorkMedia(draft.id, draft.after?.asset.id, 'preview')
  const error = before?.error || after?.error
  const ready = draft.before && draft.after && before?.src && after?.src
  const valid = draft.title.trim() && draft.service.trim() && draft.category.trim() &&
    Number.isInteger(draft.position) && draft.position >= 0 && draft.position <= 99999

  return (
    <WorkDialog title="Предпросмотр публикации" onCancel={onClose}>
      {ready && draft.before && draft.after && before?.src && after?.src ? (
        <BeforeAfterSlider
          before={{ ...draft.before.asset, transform: draft.before.transform, src: before.src }}
          after={{ ...draft.after.asset, transform: draft.after.transform, src: after.src }}
          title={draft.service.trim() || draft.title.trim() || 'Работа'}
        />
      ) : <p role={error ? 'alert' : 'status'}>{error || 'Загружаем предпросмотр…'}</p>}
      {publish && !valid && <p className="work-error text-sm">Укажите название, услугу, категорию и корректный порядок показа.</p>}
      <div className="flex flex-wrap gap-2">
        <button type="button" className="work-button" disabled={busy} onClick={onClose}>Закрыть</button>
        {publish && (
          <button type="button" className="work-button admin-action" disabled={busy || !ready || !valid}
            onClick={onPublish}>
            {draft.status === 'published' ? 'Сохранить опубликованную работу' : 'Подтвердить публикацию'}
          </button>
        )}
      </div>
    </WorkDialog>
  )
}
